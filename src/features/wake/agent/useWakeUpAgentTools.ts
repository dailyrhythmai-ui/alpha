/**
 * Client-side tool surface for the Wake-up agent (Dawn). Dawn writes
 * morning `prg_*` keys (prg_wake_up_status, prg_wake_up_actual,
 * prg_daily_brief_useful) directly via `write_progress_logs` — same
 * canonical writer the rest of the agents use.
 *
 * 7-tool minimal surface. No per-pillar wrapper tools: trends come from
 * the shared `read_analytics_insights` with `source_domain: "wake_up"`,
 * and the 3 fixed wake questions are baked into Dawn's system prompt
 * instead of fetched via `read_agent_questions`.
 */
import { useMemo } from "react";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";
import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "wake_up_agent" });

export function useWakeUpAgentTools(): Record<string, AgentToolFn> {
  const append_reflection = useReflectionTool("wake_up_agent");
  return useMemo(
    () => ({
      // Writers
      write_progress_logs: tool("write_progress_logs"),
      // Lets Dawn persist `onb_wake_up_time` / `onb_wake_brief_type`
      // mid-call so the next brief reflects the change immediately.
      write_user_preferences: tool("write_user_preferences"),
      write_agent_routines: tool("write_agent_routines"),
      // Readers
      read_progress_logs: tool("read_progress_logs"),
      read_agent_routines: tool("read_agent_routines"),
      // Shared analytics reader — Dawn MUST call with
      // `source_domain: "wake_up"` (enforced server-side via the agent's
      // entry in the reconcile registry; see _shared/agent-reconcile.ts).
      read_analytics_insights: tool("read_analytics_insights"),
      // Free-form morning reflection — standard across every agent.
      append_reflection,
    }),
    [append_reflection],
  );
}
