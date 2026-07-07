/**
 * Default agent context loader — used by every agent in AGENT_BINDINGS
 * (main_agent, analytics_agent, feedback_agent, support_agent).
 *
 * Returns a flat string map that the ActiveAgentProvider passes to
 * `conversation.startSession({ dynamicVariables })`. ElevenLabs substitutes
 * these into the agent's system prompt, first message, AND server-side tool
 * definitions (URL, headers, body) via {{var_name}} placeholders configured
 * in the ElevenLabs dashboard.
 *
 * Currently exposes:
 *   - user_id          — required by server-side tools that scope by user
 *   - organisation_id  — multi-tenant scope (one org per Supabase project)
 *   - first_name       — used in greeting / system prompt
 *
 * IMPORTANT: every variable referenced by an ElevenLabs server tool MUST be
 * present here, otherwise the conversation fails with
 * "Missing required dynamic variables in tools: {...}".
 */
import { getProfileBasicsFn } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

// Module-level dedupe: every agent's context loader funnels through this
// single in-flight promise, so the eager preload across all 8 agents only
// fires one `getProfileBasicsFn` request instead of eight.
let inflight: Promise<Record<string, string> | null> | null = null;
let cached: Record<string, string> | null = null;
let cachedAt = 0;
const TTL_MS = 60_000;

export async function loadDefaultAgentContext(): Promise<Record<string, string> | null> {
  const now = Date.now();
  if (cached && now - cachedAt < TTL_MS) return cached;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const basics = await callAuthedServerFn(getProfileBasicsFn);
      if (!basics) return null;
      const ctx = {
        user_id: basics?.user_id ?? "",
        organisation_id: basics?.organisation_id ?? "",
        first_name: basics?.first_name ?? "",
      };
      cached = ctx;
      cachedAt = Date.now();
      return ctx;
    } catch (err) {
      console.error("[default-agent-context] fetch failed:", err);
      return null;
    }
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
