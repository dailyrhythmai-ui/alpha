import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useMainAgentTools } from "./useAgentTools";

export const manifest: AgentManifest = {
  key: "main_agent",
  useTools: useMainAgentTools,
  capabilities: [
    "profile.read",
    "profile.write",
    "preferences.read",
    "preferences.write",
    "routines.read",
    "routines.write",
    "progress.read",
    "progress.write",
    "analytics.read",
    "wellbeing.read",
    "reflection.write",
  ],
  contextLoaders: ["default", "progress", "reflection"],
};
