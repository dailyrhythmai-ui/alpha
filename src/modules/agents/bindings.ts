/**
 * AGENT_BINDINGS — code-side behaviour map for the global Active Agent provider.
 *
 * The database (public.agents) owns availability (status), naming, and the
 * ElevenLabs external_id. Code owns the things a row can't store: the typed
 * client tool hook and any optional contextual update loader.
 *
 * Onboarding is intentionally NOT bound here — it runs on its own isolated
 * ConversationProvider inside <VoiceOnboarding>. Onboarding seeds dynamic
 * variables directly via getOnboardingVoiceToken (see onboarding-voice.functions.ts).
 *
 * Every agent uses the SAME default context loader so that ElevenLabs server-side
 * tools referencing {{user_id}}, {{organisation_id}}, {{first_name}} resolve
 * correctly across every agent.
 *
 * Agents that own a support routine (currently support_agent; later
 * meditation_agent, coach_agent, …) ALSO receive routine dynamic variables:
 *   {{routine_key}} {{context}} {{custom_text}} {{context_key}} {{channel}}
 * via `loadRoutineContextFor(agent_key)`. Other agents get empty strings so
 * the same dashboard tools don't fail with "missing dynamic variables".
 */
import type { AgentId } from "./registry";
import type { AgentManifest } from "./manifest-types";
import { useFeedbackAgentTools } from "./tool-sets/feedback-agent-tools";
import { manifest as mainManifest } from "@/features/main/agent/manifest";
import { manifest as supportManifest } from "@/features/support/agent/manifest";
import { manifest as wellbeingManifest } from "@/features/wellbeing/agent/manifest";
import { manifest as meditationManifest } from "@/features/meditation/agent/manifest";
import { manifest as wakeManifest } from "@/features/wake/agent/manifest";
import { manifest as habitManifest } from "@/features/habits/agent/manifest";
import { manifest as analyticsManifest } from "@/features/analytics/agent/manifest";
import { composeAgentContext } from "./context-loaders/registry";

type ToolFn = (params?: Record<string, unknown>) => Promise<string>;
type ToolsHook = () => Record<string, ToolFn>;
type ContextLoader = () => Promise<Record<string, string> | null>;

export interface AgentBinding {
  useTools: ToolsHook;
  loadContext?: ContextLoader;
}

/**
 * Manifests authored under `src/features/*\/agent/manifest.ts` are the
 * source of truth for which client tools and which context loaders an agent
 * gets. `analytics_agent` and `feedback_agent` keep their lightweight
 * tool-set files here (they don't own a domain feature folder).
 */
const MANIFESTS: Record<AgentId, AgentManifest> = {
  main_agent: mainManifest,
  support_agent: supportManifest,
  wellbeing_agent: wellbeingManifest,
  meditation_agent: meditationManifest,
  wake_up_agent: wakeManifest,
  habit_agent: habitManifest,
  analytics_agent: analyticsManifest,
  // feedback_agent has no domain manifest yet; synthesise one inline.
  feedback_agent: {
    key: "feedback_agent",
    useTools: useFeedbackAgentTools,
    capabilities: ["feedback.write"],
    contextLoaders: ["default"],
  },
  // roxy_agent (experimental) — no tools yet; default context only.
  roxy_agent: {
    key: "roxy_agent",
    useTools: () => ({}),
    capabilities: [],
    contextLoaders: ["default"],
  },
};

function bindingFor(agentKey: AgentId): AgentBinding {
  return {
    useTools: MANIFESTS[agentKey].useTools,
    loadContext: () => composeAgentContext(agentKey, MANIFESTS[agentKey].contextLoaders),
  };
}

export const AGENT_BINDINGS: Record<AgentId, AgentBinding> = {
  main_agent: bindingFor("main_agent"),
  analytics_agent: bindingFor("analytics_agent"),
  feedback_agent: bindingFor("feedback_agent"),
  support_agent: bindingFor("support_agent"),
  wellbeing_agent: bindingFor("wellbeing_agent"),
  meditation_agent: bindingFor("meditation_agent"),
  wake_up_agent: bindingFor("wake_up_agent"),
  habit_agent: bindingFor("habit_agent"),
  roxy_agent: bindingFor("roxy_agent"),
};
