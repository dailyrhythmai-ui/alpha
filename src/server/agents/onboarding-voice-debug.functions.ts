import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { throwSupabaseError } from "@/server/features/errors";

async function requireAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "org_admin")
    .maybeSingle();
  if (error) throwSupabaseError(error, "error");
  if (!data) throw new Error("Forbidden: org_admin required");
}

/**
 * Debug-only: returns the exact dynamic variables we'd send to the ElevenLabs
 * onboarding agent for the current user, plus the resolved agent id and the
 * canonical client-tool name. Does NOT mint a conversation token (saves
 * credits and avoids opening a real session).
 *
 * Used by /admin/agents to verify wiring before testing the live agent.
 */
export const getOnboardingVoiceDebug = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireAdmin(userId);

    const FALLBACK_AGENT_ID =
      process.env.ELEVENLABS_ONBOARDING_AGENT_ID ?? "agent_6501kpxh2a4eft4ve74ebwjse9vy";

    const { data: agent } = await supabaseAdmin
      .from("agents")
      .select("key, agent_type, role")
      .or("agent_type.eq.onboarding,role.eq.onboarding")
      .maybeSingle();
    const agentKey = agent?.key ?? "aria_onboarding";

    const { data: link } = await supabaseAdmin
      .from("agent_provider_links")
      .select("external_agent_id, status, provider")
      .eq("agent_key", agentKey)
      .eq("provider", "elevenlabs")
      .is("organisation_id", null)
      .maybeSingle();

    const externalId =
      link?.status === "active" && link.external_agent_id
        ? link.external_agent_id
        : FALLBACK_AGENT_ID;

    const [orgId, profile] = await Promise.all([
      getCurrentOrganisationId().catch(() => null),
      supabase.from("user_profiles").select("first_name").eq("user_id", userId).maybeSingle(),
    ]);

    return {
      agentKey,
      externalAgentId: externalId,
      provider: link?.provider ?? "elevenlabs",
      clientToolName: "write_onboarding",
      dynamicVariables: {
        user_id: userId,
        organisation_id: orgId ?? "",
        first_name: profile.data?.first_name ?? "",
        agent_key: agentKey,
      },
    };
  });
