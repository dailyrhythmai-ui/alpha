// Resolves user-preference target times used by `time_deviation` scoring.
//
// Some analytics_mappings (wake / sleep / wind_down / work timing) score
// the answer as a deviation from a per-user target stored in
// `user_preferences` (e.g. `onb_wake_up_time` → "07:30"). Mappings ship
// with empty `scoring_config`; this helper resolves the target once per
// (user, canonical_key) and lets the normalizer inject it into the
// scoring config so the row gets a real `numeric_value` (drift minutes).
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import type { MappingRow } from "./types.ts";

/** canonical_key → user_preferences.question_key holding the target time. */
export const TIME_TARGET_PREF_KEY: Record<string, string> = {
  "wake_up.actual_wake_time": "onb_wake_up_time",
  "sleep.actual_time": "onb_sleep_time",
  "wind_down.start_time": "onb_wind_down_time",
  "work.start_time": "onb_work_start_time",
};

/** Composite key for the target map: `${userId}|${prefKey}`. */
export type TargetMap = Map<string, string>;

/**
 * Bulk-load `user_preferences` entries that hold target times for the
 * given users. Returns a map keyed by `${userId}|${prefKey}` → "HH:MM".
 */
export async function resolveTimeDeviationTargets(
  admin: SupabaseClient,
  args: { userIds: string[] },
): Promise<TargetMap> {
  const out: TargetMap = new Map();
  const prefKeys = Array.from(new Set(Object.values(TIME_TARGET_PREF_KEY)));
  if (!args.userIds.length || !prefKeys.length) return out;
  const { data, error } = await admin
    .from("user_preferences")
    .select("user_id, question_key, answer")
    .in("user_id", args.userIds)
    .in("question_key", prefKeys);
  if (error) {
    console.warn(`[scoring-targets] load failed: ${error.message}`);
    return out;
  }
  for (const p of data ?? []) {
    const ans = (p as any).answer;
    const raw =
      typeof ans === "string"
        ? ans
        : ans && typeof ans === "object" && typeof (ans as any).value === "string"
          ? (ans as any).value
          : null;
    if (raw && /^\d{1,2}:\d{2}/.test(raw)) {
      out.set(`${(p as any).user_id}|${(p as any).question_key}`, raw);
    }
  }
  return out;
}

/**
 * Returns a mapping with `scoring_config.target_time` populated from the
 * pre-loaded target map when (a) the mapping uses `time_deviation`
 * scoring, (b) it doesn't already carry a target_time, and (c) we have
 * a preference for this (user, canonical_key). Otherwise the original
 * mapping is returned unchanged.
 */
export function withInjectedTarget(
  mapping: MappingRow,
  userId: string,
  targets: TargetMap,
): MappingRow {
  const m = mapping as any;
  if (m.scoring_method !== "time_deviation") return mapping;
  if (m.scoring_config?.target_time) return mapping;
  const prefKey = TIME_TARGET_PREF_KEY[m.canonical_key];
  if (!prefKey) return mapping;
  const target = targets.get(`${userId}|${prefKey}`);
  if (!target) return mapping;
  return {
    ...m,
    scoring_config: { ...(m.scoring_config ?? {}), target_time: target },
  } as MappingRow;
}