/**
 * Client-side tool surface for the Meditation agent (medi).
 *
 * Medi writes meditation/sleep `prg_*` keys (prg_sleep_status,
 * prg_sleep_actual, prg_wind_down_actual, prg_wind_down_on_time)
 * directly via `write_progress_logs` — same canonical writer the rest of
 * the agents use. See `mem://architecture/agent-vs-progress-storage`.
 */
import { useMemo } from "react";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";
import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "meditation_agent" });

export function useMeditationAgentTools(): Record<string, AgentToolFn> {
  const append_reflection = useReflectionTool("meditation_agent");
  return useMemo(
    () => ({
      read_agent_questions: tool("read_agent_questions"),
      read_progress_logs: tool("read_progress_logs"),
      write_progress_logs: tool("write_progress_logs"),
      read_user_preferences: tool("read_user_preferences"),
      write_user_preferences: tool("write_user_preferences"),
      append_reflection,
    }),
    [append_reflection],
  );
}
