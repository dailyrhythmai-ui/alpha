/**
 * Wellbeing rolling-window aggregate — client mirror of the
 * `read_wellbeing_window` app-data tool. The edge function does the math;
 * this file just holds the TypeScript shape so callers (Analytics) can
 * type the response.
 *
 * Same formula as Home (30/30/25/15 of hydration/calories/activity/mood),
 * just averaged across the days in the window where the user actually
 * logged. Days without a cached `agent_daily_metrics` row are skipped.
 */

export interface WellnessBreakdown {
  hydration: number | null;
  calories: number | null;
  activity: number | null;
  mood: number | null;
}

/**
 * Raw daily quantitative totals (glasses, kcal, kcal-burnt) and the user's
 * targets at the time. Both are nullable when the user hasn't logged that
 * stream or doesn't have a profile-driven target yet (e.g. no height/weight
 * → no TDEE → no calorie target).
 */
export interface WellnessTotals {
  glasses: number | null;
  foodKcal: number | null;
  activityKcal: number | null;
}

export interface WellnessWindowDay {
  log_date: string;
  wellnessScore: number | null;
  breakdown: WellnessBreakdown;
  totals?: WellnessTotals;
  targets?: WellnessTotals;
  nutrition_goal?: "lose" | "maintain" | "gain" | null;
}

export interface WellnessWindowResponse {
  log_date: string;
  timezone: string;
  window_days: number;
  days_logged: number;
  /** 0–100 composite, or null if no logged days in window. */
  composite: number | null;
  breakdown: WellnessBreakdown;
  /** Window-level averages of raw quantitative totals. */
  averages?: WellnessTotals;
  /** Latest known target per stream. */
  targets?: WellnessTotals;
  /** User's current nutrition goal (latest in window). Defaults to "maintain". */
  nutrition_goal?: "lose" | "maintain" | "gain";
  /** How many days in the window the user hit their target per stream. */
  hit_target_days?: {
    glasses: number;
    foodKcal: number;
    activityKcal: number;
    total_logged_days: number;
  };
  series: WellnessWindowDay[];
}

/**
 * Derive a coarse trend direction by comparing the first half of the series
 * to the second half. Returns "insufficient_data" when fewer than 4 logged
 * days are present.
 */
export type WellnessWindowTrend = "up" | "down" | "flat" | "insufficient_data";

export function deriveWindowTrend(res: WellnessWindowResponse | null): WellnessWindowTrend {
  if (!res || res.series.length < 4) return "insufficient_data";
  const scored = res.series.filter(
    (s): s is WellnessWindowDay & { wellnessScore: number } => typeof s.wellnessScore === "number",
  );
  if (scored.length < 4) return "insufficient_data";
  const mid = Math.floor(scored.length / 2);
  const a = scored.slice(0, mid);
  const b = scored.slice(mid);
  const mean = (xs: typeof scored) => xs.reduce((acc, s) => acc + s.wellnessScore, 0) / xs.length;
  const delta = mean(b) - mean(a);
  if (delta >= 3) return "up";
  if (delta <= -3) return "down";
  return "flat";
}
