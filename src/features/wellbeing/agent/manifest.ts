import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useWellbeingAgentTools } from "./useWellbeingAgentTools";

export const manifest: AgentManifest = {
  key: "wellbeing_agent",
  useTools: useWellbeingAgentTools,
  capabilities: [
    "agent_questions.read",
    "agent_answers.write",
    "wellbeing.read",
    "analytics.read",
    "reflection.write",
  ],
  contextLoaders: ["default", "routine", "wellbeing", "reflection"],
};
