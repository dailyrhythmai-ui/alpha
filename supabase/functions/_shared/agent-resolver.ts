// Single source of truth for ElevenLabs agent + phone IDs at the edge (Deno).
// Node sibling: `getProviderLink` in `src/server/agents/agents.functions.ts` — keep in sync.
//
// Reads `agent_provider_links` only. No env fallbacks: if a link is missing,
// the caller surfaces a clear error so admins fix it in the DB.

// deno-lint-ignore-file no-explicit-any

export interface ProviderLink {
  external_agent_id: string | null;
  external_phone_number_id: string | null;
}

export async function resolveProviderLink(
  sb: any,
  agentKey: string,
  provider = "elevenlabs",
): Promise<ProviderLink> {
  const { data } = await sb
    .from("agent_provider_links")
    .select("external_agent_id, external_phone_number_id")
    .eq("agent_key", agentKey)
    .eq("provider", provider)
    .eq("status", "active")
    .is("organisation_id", null)
    .maybeSingle();
  return {
    external_agent_id: data?.external_agent_id ?? null,
    external_phone_number_id: data?.external_phone_number_id ?? null,
  };
}
