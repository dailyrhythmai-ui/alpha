// deno-lint-ignore-file no-explicit-any
import { corsFor, jsonResponse } from "../_shared/cors.ts";
import { adminClient, userScopedClient, writeAudit } from "../_shared/actions.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsFor(req) });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, req);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "missing_authorization" }, 401, req);
  }

  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) return jsonResponse({ error: "elevenlabs_not_configured" }, 500, req);

  let body: { agent_key?: string; mode?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, req);
  }
  const agent_key = String(body.agent_key ?? "");
  if (!agent_key) return jsonResponse({ error: "missing_agent_key" }, 400, req);
  const mode = body.mode === "text" ? "text" : "voice";

  const userClient = userScopedClient(authHeader);
  const { data: userRes, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userRes?.user) return jsonResponse({ error: "unauthenticated" }, 401, req);
  const userId = userRes.user.id;

  const admin = adminClient();

  // Parallelise the three independent reads (agent / provider link / runtime config).
  // Order of error checks below is preserved so the response contract is unchanged.
  const [agentRes, linkRes, runtimeRes] = await Promise.all([
    admin.from("agents").select("key, role, status, agent_type").eq("key", agent_key).maybeSingle(),
    admin
      .from("agent_provider_links")
      .select("external_agent_id, text_external_agent_id, status")
      .eq("agent_key", agent_key)
      .eq("provider", "elevenlabs")
      .is("organisation_id", null)
      .maybeSingle(),
    admin
      .from("agent_runtime_configs")
      .select("runtime_mode, is_active")
      .eq("agent_key", agent_key)
      .is("organisation_id", null)
      .maybeSingle(),
  ]);

  const { data: agent, error: agentErr } = agentRes;
  if (agentErr) return jsonResponse({ error: "agent_lookup_failed" }, 500, req);
  if (!agent) return jsonResponse({ error: "unknown_agent" }, 404, req);
  if (agent.status !== "active") return jsonResponse({ error: "agent_inactive" }, 403, req);
  if (agent.role === "onboarding" || agent.agent_type === "onboarding") {
    return jsonResponse({ error: "use_onboarding_token_endpoint" }, 400, req);
  }

  const link = linkRes.data;
  if (!link || link.status !== "active") {
    return jsonResponse({ error: "agent_missing_external_id" }, 500, req);
  }
  const externalAgentId =
    mode === "text" && link.text_external_agent_id
      ? link.text_external_agent_id
      : link.external_agent_id;
  if (!externalAgentId) {
    return jsonResponse({ error: "agent_missing_external_id" }, 500, req);
  }

  const runtime = runtimeRes.data;
  if (runtime && runtime.is_active === false) {
    return jsonResponse({ error: "agent_runtime_inactive" }, 403, req);
  }

  // Text chat → WebSocket signed URL (stable across turns).
  // Voice → WebRTC conversation token.
  const elevenUrl =
    mode === "text"
      ? `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(externalAgentId)}`
      : `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(externalAgentId)}`;

  const res = await fetch(elevenUrl, {
    method: "GET",
    headers: { "xi-api-key": apiKey },
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    return jsonResponse({ error: "token_mint_failed", status: res.status, body: errBody }, 502, req);
  }
  const json = (await res.json()) as { token?: string; signed_url?: string };
  if (mode === "text") {
    if (!json.signed_url) return jsonResponse({ error: "no_signed_url_returned" }, 502, req);
  } else {
    if (!json.token) return jsonResponse({ error: "no_token_returned" }, 502, req);
  }

  // Fire-and-forget audit so it doesn't block the token response.
  const auditP = writeAudit(admin, {
    user_id: userId,
    event_type: "agent_session_started",
    payload: { agent_key: agent.key, agent_id: externalAgentId, mode },
  }).catch((e) => console.error("[elevenlabs-conversation-token] audit failed:", e));
  // @ts-expect-error - EdgeRuntime is provided by Supabase functions runtime
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
    // @ts-expect-error
    EdgeRuntime.waitUntil(auditP);
  }

  return jsonResponse(
    mode === "text"
      ? { signedUrl: json.signed_url, agentKey: agent.key }
      : { conversationToken: json.token, agentKey: agent.key },
    200,
    req,
  );
});
