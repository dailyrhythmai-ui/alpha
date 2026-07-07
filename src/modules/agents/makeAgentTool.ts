/**
 * Shared ElevenLabs client-tool wrapper for every agent (Aria / Support / …).
 *
 * Centralises the contract so all agents behave identically:
 *   - dispatch via `callAppTool` (single transport surface)
 *   - never throw to ElevenLabs — always return a stringified `{ ok, … }`
 *   - UI refresh after writes is handled INSIDE `callAppTool` via
 *     `notifyDataChanged`, so we don't double-fire it here.
 *
 * If you find yourself adding agent-specific behaviour, prefer extending
 * the action handler in `supabase/functions/_shared/actions.ts` over
 * branching here — the client wrapper should stay dumb.
 */
import { callAppTool } from "@/modules/agents/app-client";

export type AgentToolFn = (params?: Record<string, unknown>) => Promise<string>;

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value ?? { ok: true });
  } catch {
    return JSON.stringify({ ok: false, error: "serialise_failed" });
  }
}

export function makeAgentTool(tool_key: string, opts: { agent_key?: string } = {}): AgentToolFn {
  return async (params: Record<string, unknown> = {}) => {
    try {
      const out = await callAppTool(tool_key, params, {
        agent_key: opts.agent_key,
      });
      return safeStringify(out);
    } catch (e) {
      return JSON.stringify({
        ok: false,
        error: e instanceof Error ? e.message : "tool_failed",
      });
    }
  };
}
