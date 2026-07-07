/**
 * Static agent registry. Single source of truth for the agents that are
 * exposed via the global ActiveAgent shell + /agents/$slug routes.
 *
 * NOTE: `onboarding_agent` is intentionally NOT in this registry — it runs
 * inside the isolated <VoiceOnboarding> ConversationProvider, not the
 * global ActiveAgent shell.
 */
import type { OrbVariant } from "@/components/GradientOrb";

export const AGENT_IDS = [
  "main_agent",
  "analytics_agent",
  "feedback_agent",
  "support_agent",
  "wellbeing_agent",
  "meditation_agent",
  "wake_up_agent",
  "habit_agent",
  "roxy_agent",
] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export type AgentFeatureKey =
  | "aria"
  | "analytics"
  | "feedback"
  | "support"
  | "wellbeing"
  | "meditation"
  | "wake"
  | "habit"
  | "roxy";

export interface AgentConfig {
  id: AgentId;
  name: string;
  displayName: string;
  tagline: string;
  description: string;
  orbVariant: Exclude<OrbVariant, "paused">;
  route: string;
  /** Which app feature this agent layers on. */
  featureKey: AgentFeatureKey;
  /** Human-readable name of the feature this agent owns. */
  featureLabel: string;
  /** Pages / cards this agent's feature controls. */
  featureSurfaces: string[];
}

export const AGENT_REGISTRY: Record<AgentId, AgentConfig> = {
  main_agent: {
    id: "main_agent",
    name: "aria",
    displayName: "aria",
    tagline: "Your voice companion",
    description: "Tap the orb to log progress, update profile and routines.",
    orbVariant: "default",
    route: "/agents/aria",
    featureKey: "aria",
    featureLabel: "Voice companion · log progress, profile & routines",
    featureSurfaces: ["/home → Aria orb", "/agents/aria"],
  },
  analytics_agent: {
    id: "analytics_agent",
    name: "archie",
    displayName: "archie",
    tagline: "Patterns and insights",
    description: "Talks through trends and insights from your progress data.",
    orbVariant: "orange",
    route: "/agents/archie",
    featureKey: "analytics",
    featureLabel: "Trends, patterns and insights from your data",
    featureSurfaces: ["/analytics → Archie talk + insights", "/agents/archie"],
  },
  feedback_agent: {
    id: "feedback_agent",
    name: "anna",
    displayName: "anna",
    tagline: "Share what's on your mind",
    description: "Tap the orb to share what's working, what's not, and help us improve.",
    orbVariant: "default",
    route: "/agents/anna",
    featureKey: "feedback",
    featureLabel: "Collect product feedback from users",
    featureSurfaces: ["/feedback", "/agents/anna"],
  },
  support_agent: {
    id: "support_agent",
    name: "aria",
    displayName: "aria",
    tagline: "Daily support check-ins",
    description:
      "Sends a daily check-in via your chosen channel and analyses your responses alongside your progress.",
    orbVariant: "default",
    route: "/agents/support",
    featureKey: "support",
    featureLabel: "Daily cross-channel check-ins (in-app / SMS / WhatsApp / voice)",
    featureSurfaces: ["/home → Support card", "/progress → Support card", "/agents/support"],
  },
  wellbeing_agent: {
    id: "wellbeing_agent",
    name: "ellen",
    displayName: "ellen",
    tagline: "Hydration · calories · mood",
    description:
      "Tracks hydration, calories in/out and mood against NHS-sourced targets to give you a daily wellness score.",
    orbVariant: "peach",
    route: "/agents/wellbeing",
    featureKey: "wellbeing",
    featureLabel: "Hydration, nutrition and mood vs daily targets",
    featureSurfaces: [
      "/home → Wellbeing section",
      "/progress → Wellbeing card",
      "/analytics → Wellbeing card",
      "/agents/wellbeing",
    ],
  },
  meditation_agent: {
    id: "meditation_agent",
    name: "medi",
    displayName: "medi",
    tagline: "Meditation · breathwork · wind-down",
    description: "Tap the orb for a guided meditation, breathwork or wind-down chat.",
    orbVariant: "indigo",
    route: "/agents/medi",
    featureKey: "meditation",
    featureLabel: "Guided meditation, breathwork and wind-down",
    featureSurfaces: [
      "/home → Meditation card",
      "/progress → Meditation card",
      "/analytics → Meditation card",
      "/agents/medi",
    ],
  },
  wake_up_agent: {
    id: "wake_up_agent",
    name: "dawn",
    displayName: "dawn",
    tagline: "Your morning alarm",
    description: "Wakes you up, logs your wake time and gets your day started.",
    orbVariant: "gold",
    route: "/agents/dawn",
    featureKey: "wake",
    featureLabel: "Morning alarm + wake-time logging",
    featureSurfaces: [
      "/home → Wake-up card",
      "/progress → Wake card",
      "/analytics → Wake card",
      "/agents/dawn",
    ],
  },
  habit_agent: {
    id: "habit_agent",
    name: "hugo",
    displayName: "Hugo",
    tagline: "Habit · Build better habits, one day at a time",
    description: "Helps you pick, commit to and check in on your daily habit.",
    orbVariant: "peach",
    route: "/agents/hugo",
    featureKey: "habit",
    featureLabel: "Pick, commit to and check in on one daily habit",
    featureSurfaces: [
      "/home → Habit card",
      "/progress → Habit card",
      "/analytics → Habit card",
      "/agents/hugo",
    ],
  },
  roxy_agent: {
    id: "roxy_agent",
    name: "roxy",
    displayName: "roxy",
    tagline: "Experimental",
    description: "Experimental agent, early access.",
    orbVariant: "blue-red",
    route: "/agents/roxy",
    featureKey: "roxy",
    featureLabel: "Experimental agent",
    featureSurfaces: ["/settings → Experimental", "/agents/roxy"],
  },
};
