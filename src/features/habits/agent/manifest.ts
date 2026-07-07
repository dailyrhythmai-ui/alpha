import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useHabitAgentTools } from "./useHabitAgentTools";

export const manifest: AgentManifest = {
  key: "habit_agent",
  useTools: useHabitAgentTools,
  capabilities: [
    "agent_questions.read",
    "agent_answers.write",
    "reflection.write",
  ],
  contextLoaders: ["default", "routine", "habit", "reflection"],
};
