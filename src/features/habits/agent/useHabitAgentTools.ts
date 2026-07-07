/**
 * Client-side tool surface for the Habit agent.
 *
 * Habit writes `prg_habit_completion` directly via `write_progress_logs` —
 * see `mem://architecture/agent-vs-progress-storage`. There is no bridge /
 * mapping layer; the agent sends canonical `prg_*` keys.
 */
import { useMemo } from "react";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";
import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "habit_agent" });

export function useHabitAgentTools(): Record<string, AgentToolFn> {
  const append_reflection = useReflectionTool("habit_agent");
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
