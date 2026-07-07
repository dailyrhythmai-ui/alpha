// Per-agent per-day derivation registry types.
//
// Every "first-class" agent (wellbeing, wake, habit, meditation, travel, …)
// gets ONE entry in `AGENT_DERIVES`. The runner takes care of:
//   - finding candidate (user, log_date) pairs from the entry's declared inputs
//   - loading those inputs in one shot per day
//   - calling `compute()` to produce numeric metrics + tone logs
//   - upserting `agent_daily_metrics` (numeric cache for Home rings, etc.)
//   - upserting `progress_logs` with source='derived' for the tone logs, so
//     the standard progress normalizer turns them into observations
//     automatically (single source of truth for analytics).
//
// Adding a new agent derivation = create one file under `derives/`, export
// an `AgentDeriveEntry`, register it in `derives/registry.ts`. No webhook,
// orchestrator, or migration changes needed.

// deno-lint-ignore-file no-explicit-any
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export type Tone = "good" | "okay" | "bad";

export interface DerivedToneLog {
  /** question_key of the derived row, e.g. "derived_hydration_tone".
   *  Must exist as an active question_definition for the org. */
  question_key: string;
  /** Canonical analytics key, kept for evidence_json only. */
  canonical_key: string;
  /** Logical pillar / sub-domain, kept for evidence_json only. */
  pillar: string;
  /** Tone the derive resolved to. */
  tone: Tone;
  /** Optional 0-100 score that produced the tone. */
  pct: number | null;
  /** Explicit question_keys that, if present in progress_logs for the same
   *  day, should beat the derived row. The runner skips writing a derived
   *  row when any of these exist for that day. */
  explicit_question_keys: string[];
}

export interface AgentDeriveContext {
  admin: SupabaseClient;
  userId: string;
  organisationId: string;
  logDate: string;
  /** Progress logs for this user+day, keyed by question_key → rows. */
  progressLogsByKey: Map<string, any[]>;
  /** Loaded user_profiles row (or null). */
  profile: any | null;
}

export interface AgentDeriveOutput {
  metrics: Record<string, unknown>;
  formula_version: string;
  tone_logs: DerivedToneLog[];
}

export interface AgentDeriveEntry {
  /** Matches agent_key on agent_daily_metrics + progress_logs.source. */
  agent_key: string;
  /** question_set_key used when writing derived progress_logs. */
  question_set_key: string;
  /** Inputs the runner pre-loads. */
  inputs: {
    progress_log_keys: string[];
    needs_profile?: boolean;
  };
  /** Compute metrics + tones for a single day. Return null to skip the day. */
  compute(ctx: AgentDeriveContext): Promise<AgentDeriveOutput | null>;
}

export interface AgentDeriveResult {
  agent_key: string;
  days_processed: number;
  derived_logs_written: number;
  skipped_explicit: number;
  agent_daily_metrics_upserts: number;
  errors: string[];
}