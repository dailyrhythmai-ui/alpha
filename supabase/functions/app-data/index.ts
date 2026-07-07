// deno-lint-ignore-file no-explicit-any
import { corsFor, jsonResponse } from "../_shared/cors.ts";
import {
  adminClient,
  getAction,
  isSurfaceAllowed,
  resolveOrganisationId,
  userScopedClient,
  writeAudit,
} from "../_shared/actions.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsFor(req) });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, req);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "missing_authorization" }, 401, req);
  }

  let body: { tool_key?: string; params?: unknown; agent_key?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, req);
  }

  const tool_key = String(body.tool_key ?? "");
  const action = getAction(tool_key);
  if (!action) return jsonResponse({ error: "unknown_tool", tool_key }, 404, req);
  if (!isSurfaceAllowed(action, "app")) {
    return jsonResponse({ error: "surface_not_allowed", tool_key }, 403, req);
  }

  const client = userScopedClient(authHeader);
  const { data: userRes, error: userErr } = await client.auth.getUser();
  if (userErr || !userRes?.user) {
    return jsonResponse({ error: "unauthenticated" }, 401, req);
  }
  const userId = userRes.user.id;

  const admin = adminClient();
  const organisationId = await resolveOrganisationId(admin);

  // Accept `params` as either a JSON object or a JSON-encoded string
  // (mirrors agent-tool-handler so both surfaces behave identically).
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
    return jsonResponse({ error: "invalid_params", details: e?.errors ?? String(e) }, 400, req);
  }

  const requestedAgentKey =
    typeof body.agent_key === "string" && body.agent_key.trim() ? body.agent_key.trim() : null;
  const effectiveAgentKey = requestedAgentKey ?? "app";
  // Only enforce agent gating when the caller explicitly identifies as an agent.
  // UI hooks (no agent_key) are trusted via the user's JWT + RLS.
  if (
    requestedAgentKey &&
    Array.isArray(action.allowedAgents) &&
    action.allowedAgents.length > 0 &&
    !action.allowedAgents.includes(effectiveAgentKey)
  ) {
    return jsonResponse(
      { error: "agent_not_allowed", tool_key, agent_key: effectiveAgentKey },
      403,
      req,
    );
  }

  try {
    const result = await action.handler(
      { client, userId, organisationId, surface: "app", agentKey: effectiveAgentKey },
      parsedInput,
    );
    if (action.auditLevel === "always") {
      await writeAudit(admin, {
        user_id: userId,
        event_type: "app_tool_called",
        payload: { tool_key, success: true, surface: "app" },
      });
    }
    return jsonResponse(result, 200, req);
  } catch (e: any) {
    const corrId = crypto.randomUUID().slice(0, 8);
    const fullMessage = e instanceof Error ? e.message : String(e);
    console.error(`[app-data] tool_failed ref=${corrId} tool=${tool_key} user=${userId}`, e);
    if (action.auditLevel !== "never") {
      await writeAudit(admin, {
        user_id: userId,
        event_type: "app_tool_called",
        payload: { tool_key, success: false, error: fullMessage, surface: "app", corr_id: corrId },
      });
    }
    return jsonResponse(
      { error: "tool_failed", message: `Request failed (ref ${corrId})`, ref: corrId },
      500,
      req,
    );
  }
});
