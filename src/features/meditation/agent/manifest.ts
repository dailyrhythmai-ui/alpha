import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useMeditationAgentTools } from "./useMeditationAgentTools";

export const manifest: AgentManifest = {
  key: "meditation_agent",
  useTools: useMeditationAgentTools,
  capabilities: [
    "agent_questions.read",
    "agent_answers.write",
    "reflection.write",
  ],
  contextLoaders: ["default", "routine", "meditation", "reflection"],
};
