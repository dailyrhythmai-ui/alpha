/**
 * Shared `append_reflection` client tool.
 *
 * Every agent that has the `reflection.write` capability in its manifest
 * gets the same tool surface. Internally it calls the `append_reflection`
 * action which appends a tagged chunk (e.g. `[medi HH:MM] …`) to today's
 * `prg_reflection_summary` row in `progress_logs`.
 *
 * Usage in an agent's `useTools()` hook:
 *
 *   import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";
 *
 *   export function useMyAgentTools() {
 *     const append_reflection = useReflectionTool("meditation_agent");
 *     return useMemo(() => ({ ...rest, append_reflection }), [append_reflection]);
 *   }
 */
import { useMemo } from "react";
import { callAppTool } from "@/modules/agents/app-client";
import type { AgentId } from "@/modules/agents/registry";

type ToolFn = (params?: Record<string, unknown>) => Promise<string>;

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value ?? { ok: true });
  } catch {
    return JSON.stringify({ ok: false, error: "serialise_failed" });
  }
}

export function useReflectionTool(agentKey: AgentId): ToolFn {
  return useMemo<ToolFn>(
    () =>
      async (params: Record<string, unknown> = {}) => {
        try {
          const out = await callAppTool("append_reflection", params, { agent_key: agentKey });
          return safeStringify(out);
        } catch (e) {
          return JSON.stringify({
            ok: false,
            error: e instanceof Error ? e.message : "tool_failed",
          });
        }
      },
    [agentKey],
  );
}
