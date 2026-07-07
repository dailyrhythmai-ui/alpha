// deno-lint-ignore-file no-explicit-any
import { corsFor, jsonResponse } from "../_shared/cors.ts";
import {
  adminClient,
  getAction,
  isSurfaceAllowed,
  resolveOrganisationId,
  writeAudit,
} from "../_shared/actions.ts";

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsFor(req) });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, req);

  const provided = req.headers.get("x-agent-secret") ?? "";
  const expected = Deno.env.get("AGENT_TOOL_SECRET") ?? "";
  if (!expected || !provided || !timingSafeEqual(provided, expected)) {
    return jsonResponse({ error: "unauthorized" }, 401, req);
  }

  let body: {
    agent_key?: string;
    user_id?: string;
    tool_key?: string;
    params?: unknown;
    conversation_id?: string;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, req);
  }

  const agent_key = String(body.agent_key ?? "");
  const user_id = String(body.user_id ?? "");
  const tool_key = String(body.tool_key ?? "");
  const conversation_id = body.conversation_id ? String(body.conversation_id) : null;
  if (!agent_key || !user_id || !tool_key) {
    return jsonResponse({ error: "missing_fields" }, 400, req);
  }

  const admin = adminClient();

  // Validate agent
  const { data: agent, error: agentErr } = await admin
    .from("agents")
    .select("key, status")
    .eq("key", agent_key)
    .maybeSingle();
  if (agentErr) return jsonResponse({ error: "agent_lookup_failed" }, 500, req);
  if (!agent || agent.status !== "active") {
    return jsonResponse({ error: "unknown_or_inactive_agent" }, 403, req);
  }

  // Validate action + agent allowlist
  const action = getAction(tool_key);
  if (!action) return jsonResponse({ error: "unknown_tool", tool_key }, 404, req);
  if (!isSurfaceAllowed(action, "voice")) {
    return jsonResponse({ error: "surface_not_allowed" }, 403, req);
  }
  if (!action.allowedAgents.includes(agent_key)) {
    return jsonResponse({ error: "agent_not_allowed_for_tool" }, 403, req);
  }

  // Validate user exists
  const { data: userLookup, error: userErr } = await admin.auth.admin.getUserById(user_id);
  if (userErr || !userLookup?.user) {
    return jsonResponse({ error: "unknown_user" }, 404, req);
  }

  // Accept `params` as either a JSON object or a JSON-encoded string.
  // ElevenLabs webhook tools often send the body's `params` field as a string
  // because their UI requires `object` properties to declare at least one
  // sub-property. Normalising here lets us keep `params` strict-typed in
  // the registry while still being friendly to LLM tool callers.
  let rawParams: unknown = body.params;
  if (typeof rawParams === "string") {
    try {
      rawParams = JSON.parse(rawParams);
    } catch {
      return jsonResponse({ error: "invalid_params_string" }, 400, req);
    }
  }

  let parsedInput: unknown;
  try {
    parsedInput = action.inputSchema.parse(rawParams ?? {});
  } catch (e: any) {
    await writeAudit(admin, {
      user_id,
      event_type: "agent_tool_called",
      payload: {
        agent_key,
        tool_key,
        success: false,
        error: "invalid_params",
        surface: "voice",
      },
    });
    return jsonResponse({ error: "invalid_params", details: e?.errors ?? String(e) }, 400, req);
  }

  const organisationId = await resolveOrganisationId(admin);
  const startedAt = new Date().toISOString();

  try {
    const result = await action.handler(
      { client: admin, userId: user_id, organisationId, surface: "voice", agentKey: agent_key },
      parsedInput,
    );
    const completedAt = new Date().toISOString();
    await writeAudit(admin, {
      user_id,
      event_type: "agent_tool_called",
      payload: { agent_key, tool_key, success: true, surface: "voice" },
    });
    await admin.from("agent_tool_calls").insert({
      organisation_id: organisationId,
      user_id,
      agent_key,
      provider: "elevenlabs",
      provider_session_id: conversation_id,
      tool_key,
      input_json: (parsedInput as Record<string, unknown>) ?? {},
      output_json: (result as Record<string, unknown>) ?? {},
      status: "success",
      started_at: startedAt,
      completed_at: completedAt,
    });
    return jsonResponse(result, 200, req);
  } catch (e: any) {
    const message = e instanceof Error ? e.message : "tool_failed";
    const completedAt = new Date().toISOString();
    await writeAudit(admin, {
      user_id,
      event_type: "agent_tool_called",
      payload: { agent_key, tool_key, success: false, error: message, surface: "voice" },
    });
    await admin.from("agent_tool_calls").insert({
      organisation_id: organisationId,
      user_id,
      agent_key,
      provider: "elevenlabs",
      provider_session_id: conversation_id,
      tool_key,
      input_json: (parsedInput as Record<string, unknown>) ?? {},
      output_json: {},
      status: "error",
      error_message: message,
      started_at: startedAt,
      completed_at: completedAt,
    });
    return jsonResponse({ error: "tool_failed", message }, 500, req);
  }
});
