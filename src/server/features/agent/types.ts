// =============================================================================
// DEFAULT AGENT-SPINE MODEL — READ BEFORE ADDING NEW AGENTS OR TABLES
// =============================================================================
// One tenant / organisation = one database. Every organisation gets the SAME
// three default agent-spine tables:
//
//   agent_routines       — scheduled/live agent setup/configuration
//   agent_sessions       — one agent interaction/check-in occurrence
//                            (e.g. one in-app check-in, one voice call,
//                             one SMS thread)
//   agent_routine_runs   — delivery attempts for scheduled routines
//
// Structured answers ALWAYS land in `progress_logs` via the mapping-driven
// writers (write_*_answers / write_progress_logs). There is no separate
// transcript table — conversation memory, if needed, is reconstructed from
// `progress_logs` + `agent_tool_calls`.
//
// All agents that use the agent spine (support_agent, wake_up_agent,
// habit_agent, meditation_agent, wellbeing_agent, …) SHARE these tables.
// Rows are separated by metadata, NOT by table:
//   - agent_key            (e.g. "support_agent", "habit_agent")
//   - context      ("general" | "custom") — the topic
//                           the user picked for the conversation
//   - context_key  (stable analytics/grouping key for a topic template)
//
// FORBIDDEN in the default schema:
//   coach_logs / coach_routines / coach_sessions / coach_mappings / coach_observations
//   medication_logs / medication_routines / medication_sessions / medication_*
//   any per-agent analytics tables
// Adding a new agent that uses the agent spine = new agent_key value, NOT new tables.
//
// SHARED ANALYTICS SPINE (UNCHANGED — always used, never per-agent):
//   analytics_mappings / analytics_observations / analytics_results /
//   analytics_insights
// =============================================================================

import type { Json } from "@/integrations/supabase/types";
// Re-export the canonical 2-mode support context catalogue so server code and
// client UI share one definition. Add new contexts in `supportContexts.ts` only.
import type { SupportContext } from "@/features/support/supportContexts";
export {
  SUPPORT_CONTEXTS,
  SUPPORT_CONTEXT_META,
  defaultPromptFor,
  isSupportContext,
} from "@/features/support/supportContexts";
export type { SupportContext } from "@/features/support/supportContexts";

export type AgentChannel = "in_app" | "sms" | "whatsapp" | "voice";

export type AgentSessionStatus = "in_progress" | "completed" | "abandoned" | "failed";

export interface AgentRoutineRow {
  id: string;
  organisation_id: string;
  user_id: string;
  agent_key: string;
  routine_key: string;
  /** Topic chip the user picked (general / custom). */
  context: SupportContext;
  /** Optional user-written text for the chosen topic. */
  custom_text: string | null;
  /** Stable analytics/grouping key for this topic. Nullable. */
  context_key: string | null;
  channel: AgentChannel;
  phone_number: string | null;
  scheduled_time: string | null; // "HH:MM:SS"
  timezone: string | null;
  status: string;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

export interface AgentSessionRow {
  id: string;
  organisation_id: string;
  user_id: string;
  routine_id: string | null;
  routine_run_id: string | null;
  agent_key: string;
  routine_key: string | null;
  /** Topic chip the user picked (general / custom). */
  context: SupportContext;
  channel: AgentChannel;
  started_at: string;
  ended_at: string | null;
  status: AgentSessionStatus;
  provider: string | null;
  provider_session_id: string | null;
  /**
   * Idempotency / external-grouping key. Nullable.
   * Unique per (organisation_id, user_id, session_key) when set.
   */
  session_key: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
}
