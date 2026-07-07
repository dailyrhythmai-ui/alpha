// Shared interfaces for analytics-refresh modules.
// Keep here (not in any domain module) to avoid circular imports.
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

/* ── normalizer registry ─────────────────────────────────────────────────── */

export interface NormalizerLoaderArgs {
  userId: string;
  organisationId: string;
  sinceIso: string;
}

export interface SourceNormalizer {
  domain: string;
  sourceTable: string;
  loadRecentIds: (admin: SupabaseClient, args: NormalizerLoaderArgs) => Promise<string[]>;
  normalize: (admin: SupabaseClient, ids: string[]) => Promise<number>;
}

/* ── scoring ─────────────────────────────────────────────────────────────── */

export type ScoringMethod =
  | "category_to_score"
  | "numeric_normalize"
  | "classification"
  | "time_deviation"
  | "boolean_presence"
  | "tag_count"
  | "linear"
  | "sum_per_day"
  | "tag_tone_map"
  | "ai_estimate_numeric"
  | "llm_tone"
  | "passthrough_category"
  | "passthrough_text";

export interface ClassificationBucket {
  label: string;
  rank: number;
  operator: "<=" | ">=" | "<" | ">" | "==" | "between";
  value?: number;
  min?: number;
  max?: number;
}

export interface ScoringConfig {
  map?: Record<string, number>;
  min?: number;
  max?: number;
  normalize_to?: number;
  classification?: Record<string, ClassificationBucket>;
  target_time?: string;
  target?: number;
  field?: string;
  tone_map?: Record<string, string>;
  [k: string]: unknown;
}

export interface MappingRow {
  id: string;
  organisation_id: string;
  question_set_key: string;
  question_key: string;
  field: string | null;
  analytics_key: string;
  analytics_label: string;
  canonical_key: string;
  signal_type: string;
  value_type: string;
  value_direction: string | null;
  scoring_method: ScoringMethod;
  scoring_config: ScoringConfig;
  include_in_trends: boolean;
  include_in_relationships: boolean;
  include_in_insights: boolean;
  status: string;
}

export interface ScoringResult {
  numeric_value?: number | null;
  normalized_value?: number | null;
  boolean_value?: boolean | null;
  category_value?: string | null;
  tag_values?: string[] | null;
  text_value?: string | null;
  time_value?: string | null;
  date_value?: string | null;
  duration_seconds?: number | null;
  classification_key?: string | null;
  classification_label?: string | null;
  classification_rank?: number | null;
  skip?: boolean;
  evidence?: Record<string, unknown>;
}

/* ── observations / windows ──────────────────────────────────────────────── */

export type WindowType = "rolling_7d" | "rolling_30d" | "rolling_90d";

export interface ObservationRow {
  id: string;
  organisation_id: string;
  user_id: string;
  analytics_key: string;
  analytics_label: string | null;
  canonical_key: string;
  signal_type: string;
  value_type: string;
  log_date: string;
  numeric_value: number | null;
  normalized_value: number | null;
  category_value: string | null;
  tag_values: string[] | null;
  classification_key: string | null;
  classification_label: string | null;
  classification_rank: number | null;
  source_domain?: string | null;
  agent_key?: string | null;
}

export interface SupportObsRow {
  id: string;
  organisation_id: string;
  user_id: string;
  analytics_key: string;
  analytics_label: string | null;
  canonical_key: string;
  signal_type: string;
  source_domain: string;
  log_date: string;
  numeric_value: number | null;
  normalized_value: number | null;
  category_value: string | null;
  text_value: string | null;
  agent_key: string | null;
}
