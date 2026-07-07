import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { throwSupabaseError } from "@/server/features/errors";

const FALLBACK_ONBOARDING_AGENT_ID =
  process.env.ELEVENLABS_ONBOARDING_AGENT_ID ?? "agent_6501kpxh2a4eft4ve74ebwjse9vy";

async function loadOnboardingAgent() {
  const { data: agent } = await supabaseAdmin
    .from("agents")
    .select("key, agent_type, role")
    .or("agent_type.eq.onboarding,role.eq.onboarding")
    .maybeSingle();

  const agentKey = agent?.key ?? "aria_onboarding";

  // Source of truth: agent_provider_links.
  const { data: link } = await supabaseAdmin
    .from("agent_provider_links")
    .select("external_agent_id, status")
    .eq("agent_key", agentKey)
    .eq("provider", "elevenlabs")
    .is("organisation_id", null)
    .maybeSingle();

  const externalId =
    link?.status === "active" && link.external_agent_id
      ? link.external_agent_id
      : FALLBACK_ONBOARDING_AGENT_ID;

  // Source of truth: agent_runtime_configs (for tools, mode).
  const { data: runtime } = await supabaseAdmin
    .from("agent_runtime_configs")
    .select("runtime_mode, primary_provider, config_json")
    .eq("agent_key", agentKey)
    .is("organisation_id", null)
    .maybeSingle();

  const cfg = (runtime?.config_json ?? {}) as Record<string, unknown>;
  const tools = Array.isArray(cfg.tools) ? (cfg.tools as string[]) : [];

  return {
    key: agentKey,
    external_id: externalId,
    provider: runtime?.primary_provider ?? "elevenlabs",
    kind:
      runtime?.runtime_mode === "external_managed"
        ? "realtime"
        : (runtime?.runtime_mode ?? "realtime"),
    tools,
  };
}

type VoiceEvent =
  | "onboarding_voice_started"
  | "onboarding_voice_completed"
  | "onboarding_voice_aborted"
  | "onboarding_voice_error";

export const getOnboardingVoiceToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not configured");

    const agent = await loadOnboardingAgent();
    if (agent.provider !== "elevenlabs" || agent.kind !== "realtime") {
      throw new Error(
        `Onboarding agent provider/kind not yet supported: ${agent.provider}/${agent.kind}`,
      );
    }
    const agentId = agent.external_id;
    if (!agentId) throw new Error("Onboarding agent has no external_id configured");

    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
      { method: "GET", headers: { "xi-api-key": apiKey } },
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to mint ElevenLabs conversation token (${res.status}): ${body}`);
    }

    const json = (await res.json()) as { token?: string };
    if (!json.token) throw new Error("ElevenLabs returned no token");

    const { supabase, userId } = context;
    await supabase.from("audit_log").insert({
      user_id: userId,
      event_type: "onboarding_voice_started",
      payload: { agent_key: agent.key, agent_id: agentId },
    });

    // Best-effort fetch of profile basics so the onboarding agent receives
    // the same dynamic variables shape ({{user_id}}, {{organisation_id}},
    // {{first_name}}) as every other agent. first_name is typically empty
    // pre-onboarding — the agent collects it during the conversation.
    const [orgId, profile] = await Promise.all([
      getCurrentOrganisationId().catch(() => null),
      supabase.from("user_profiles").select("first_name").eq("user_id", userId).maybeSingle(),
    ]);

    return {
      conversationToken: json.token,
      agentId,
      agentKey: agent.key,
      provider: agent.provider,
      kind: agent.kind,
      declaredTools: agent.tools,
      dynamicVariables: {
        user_id: userId,
        organisation_id: orgId ?? "",
        first_name: profile.data?.first_name ?? "",
        agent_key: agent.key,
      },
    };
  });

export const logOnboardingVoiceEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { event: VoiceEvent; payload?: Record<string, unknown> }) => {
    const allowed: VoiceEvent[] = [
      "onboarding_voice_started",
      "onboarding_voice_completed",
      "onboarding_voice_aborted",
      "onboarding_voice_error",
    ];
    if (!allowed.includes(input.event)) throw new Error(`Invalid event: ${input.event}`);
    return { event: input.event, payload: input.payload ?? {} };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("audit_log").insert({
      user_id: userId,
      event_type: data.event,
      payload: { agent_key: "aria_onboarding", ...data.payload },
    });
    if (error) throwSupabaseError(error, "error");
    return { ok: true };
  });
