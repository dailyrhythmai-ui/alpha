import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useSupportAgentTools } from "./useSupportAgentTools";

export const manifest: AgentManifest = {
  key: "support_agent",
  useTools: useSupportAgentTools,
  capabilities: [
    "profile.read",
    "preferences.read",
    "routines.read",
    "routines.write",
    "progress.read",
    "progress.write",
    "agent_questions.read",
    "agent_answers.write",
    "reflection.write",
  ],
  contextLoaders: ["default", "routine", "reflection", "progress"],
};
