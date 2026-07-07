/**
 * Public API for the `support` feature.
 *
 * Owns:
 *  - The Support cards (Home / Progress / Analytics).
 *  - The `support_agent` runtime tool surface (used by the global ActiveAgent
 *    voice/orb shell).
 *  - Re-exports of the agent spine types for convenience.
 *
 * Does NOT own:
 *  - Server logic. That lives in `src/server/features/agent/*` and other
 *    features call into it through `helpers.server.ts` (writes) or the
 *    server functions (reads/writes from the support UI itself).
 *
 * Boundary rules:
 *  - Onboarding, profile, progress, analytics, feedback, and other agent
 *    tool-sets must NOT import the support cards or agent hook from anywhere
 *    other than this index.
 *  - The support feature must NOT import from sibling feature folders or
 *    from sibling agent tool-sets (main / analytics / feedback / onboarding).
 */
export { SupportProgressCard } from "./components/SupportProgressCard";
export { SupportHomeCard } from "./components/SupportHomeCard";
export { AppNotificationsCard } from "./components/AppNotificationsCard";
export { useSupportAgentTools } from "./agent/useSupportAgentTools";
export { manifest as supportAgentManifest } from "./agent/manifest";
export type {
  AgentChannel,
  SupportContext,
  AgentRoutineRow,
  AgentSessionRow,
} from "@/server/features/agent/types";
