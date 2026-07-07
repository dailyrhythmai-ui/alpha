import type { AgentManifest } from "@/modules/agents/manifest-types";
import { useAnalyticsAgentTools } from "./useAgentTools";

export const manifest: AgentManifest = {
  key: "analytics_agent",
  useTools: useAnalyticsAgentTools,
  capabilities: ["analytics.read", "wellbeing.read"],
  contextLoaders: ["default"],
};
