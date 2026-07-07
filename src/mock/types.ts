import type { OrbVariant } from "@/components/GradientOrb";

/**
 * Minimal agent-shape types kept after the founder/multi-tenant cleanup.
 * Originally part of a much larger mock catalogue — only the types still
 * consumed by the user-facing agents UI (`src/modules/agents/components/*`,
 * `src/features/agents/adapter.ts`) remain.
 */

export type Status = "active" | "draft" | "paused" | "error" | "shell" | "not_configured";

export type AgentKey =
  | "onboarding_agent"
  | "main_agent"
  | "wake_up_agent"
  | "wind_down_agent"
  | "analytics_agent"
  | "feedback_agent"
  | "support_agent"
  | "habit_agent"
  | "meditation_agent"
  | "responsibility_agent"
  | "multimodal_coach"
  | "autonomous_planner"
  | "sleep_agent";

export type AgentTier = "free" | "plus" | "pro" | "ultra";
export type AgentMode = "voice" | "text" | "multimodal" | "autonomous";
export type AgentProvider = "elevenlabs" | "openai" | "custom" | "lovable_ai";

export interface Agent {
  id: string;
  key: AgentKey;
  name: string;
  persona: string;
  tagline: string;
  description: string;
  scope: "global" | "org";
  orgSlug?: string;
  status: Status;
  orbVariant: OrbVariant;
  channels: string[];
  inputTypes: string[];
  toolCount: number;
  tier: AgentTier;
  mode: AgentMode;
  provider: AgentProvider;
  runs7d?: number;
}
