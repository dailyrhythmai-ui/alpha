/**
 * Client-side tool surface for the Wellbeing agent.
 *
 * Uses `read_agent_questions` to fetch the wellbeing question set and
 * `write_wellbeing_answers` to persist answers directly into
 * `progress_logs` — same single-writer pathway every other agent uses.
 *
 * Adds one wellbeing-specific read tool: `read_wellbeing_today` which
 * returns BMR / TDEE / targets / wellness score from
 * `agent_daily_metrics`.
 */
import { useMemo } from "react";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";
import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "wellbeing_agent" });

export function useWellbeingAgentTools(): Record<string, AgentToolFn> {
  const append_reflection = useReflectionTool("wellbeing_agent");
  return useMemo(
    () => ({
      read_agent_questions: tool("read_agent_questions"),
      write_wellbeing_answers: tool("write_wellbeing_answers"),
      read_wellbeing_today: tool("read_wellbeing_today"),
      read_wellbeing_window: tool("read_wellbeing_window"),
      // Shared insights reader — Ellen MUST call with
      // `source_domain: "wellbeing"`. Per-pillar wrapper tools were
      // retired; the shared reader filters server-side.
      read_analytics_insights: tool("read_analytics_insights"),
      read_wellbeing_observations: tool("read_wellbeing_observations"),
      log_food_entry: tool("log_food_entry"),
      log_activity_entry: tool("log_activity_entry"),
      log_mood_checkin: tool("log_mood_checkin"),
      log_water_entry: tool("log_water_entry"),
      read_user_preferences: tool("read_user_preferences"),
      write_user_preferences: tool("write_user_preferences"),
      append_reflection,
    }),
    [append_reflection],
  );
}
