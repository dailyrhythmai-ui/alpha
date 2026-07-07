import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useWakeUpAgentTools } from "./useWakeUpAgentTools";

export const manifest: AgentManifest = {
  key: "wake_up_agent",
  useTools: useWakeUpAgentTools,
  capabilities: [
    "agent_questions.read",
    "agent_answers.write",
    "reflection.write",
  ],
  contextLoaders: ["default", "routine", "wake", "reflection"],
};
