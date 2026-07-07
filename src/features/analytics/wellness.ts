import type { AnalyticsResultRow } from "./types";
import { Droplets, UtensilsCrossed, Activity, Smile, type LucideIcon } from "lucide-react";
import { shiftIsoDate, todayIsoInZone } from "@/lib/local-date";

export type WellnessMetricKey = "hydration" | "nutrition" | "activity" | "mood";

export type WellnessTrend = "up" | "down" | "flat" | "insufficient_data";

export type NutritionGoal = "lose" | "maintain" | "gain";
export const DEFAULT_NUTRITION_GOAL: NutritionGoal = "maintain";

export function normaliseNutritionGoal(v: unknown): NutritionGoal {
  const s = typeof v === "string" ? v.toLowerCase().trim() : "";
  if (s === "lose" || s === "gain" || s === "maintain") return s as NutritionGoal;
  return DEFAULT_NUTRITION_GOAL;
}

export type WellnessTile = {
  key: WellnessMetricKey;
  label: string;
  icon: LucideIcon;
  /** 0-100 score, or null when no data */
  score: number | null;
  trend: WellnessTrend;
  sampleCount: number;
  classification: string | null;
};

export type WellnessSummary = {
  /** 0-100 composite or null */
  composite: number | null;
  trend: WellnessTrend;
  /** Avg across 4 sub-trends (composite_now - composite_prev) in points (0-100) */
  delta: number | null;
  daysLogged: number;
  tiles: WellnessTile[];
  /** True when at least one tile has a score */
  hasData: boolean;
};

const METRICS: Array<{
  key: WellnessMetricKey;
  canonicalKey: string;
  label: string;
  icon: LucideIcon;
}> = [
  { key: "hydration", canonicalKey: "wellness.hydration", label: "Hydration", icon: Droplets },
  {
    key: "nutrition",
    canonicalKey: "wellness.nutrition",
    label: "Nutrition",
    icon: UtensilsCrossed,
  },
  { key: "activity", canonicalKey: "wellness.activity", label: "Activity", icon: Activity },
  { key: "mood", canonicalKey: "wellness.mood", label: "Mood", icon: Smile },
];

function pickLatestTrend(
  rows: AnalyticsResultRow[],
  canonicalKey: string,
): AnalyticsResultRow | null {
  const matches = rows.filter((r) => r.canonical_key === canonicalKey && r.result_type === "trend");
  if (matches.length === 0) return null;
  matches.sort((a, b) => b.computed_at.localeCompare(a.computed_at));
  return matches[0];
}

function pickLatestClassification(rows: AnalyticsResultRow[], canonicalKey: string): string | null {
  const cls = rows
    .filter((r) => r.canonical_key === canonicalKey && r.result_type === "classification")
    .sort((a, b) => b.computed_at.localeCompare(a.computed_at))[0];
  return cls?.classification_label ?? null;
}

function meanFromTrend(row: AnalyticsResultRow | null): number | null {
  if (!row) return null;
  if (typeof row.value_numeric === "number") return row.value_numeric;
  const m = row.value_json?.mean;
  return typeof m === "number" ? m : null;
}

function trendDirection(row: AnalyticsResultRow | null, sample: number): WellnessTrend {
  if (!row || sample < 2) return "insufficient_data";
  const dir = row.direction;
  if (dir === "up" || dir === "down" || dir === "flat") return dir;
  return "flat";
}

/**
 * Build the Wellness summary from analytics_results.
 * Each sub-score is the latest rolling trend's mean (0-1) scaled to 0-100.
 * Composite is the equal-weight mean of available sub-scores.
 */
export function selectWellnessSummary(
  results: AnalyticsResultRow[],
  daysCovered: number,
): WellnessSummary {
  const tiles: WellnessTile[] = METRICS.map((m) => {
    const trendRow = pickLatestTrend(results, m.canonicalKey);
    const meanNorm = meanFromTrend(trendRow);
    const sample = trendRow?.sample_count ?? 0;
    const score = meanNorm === null ? null : Math.round(meanNorm * 100);
    return {
      key: m.key,
      label: m.label,
      icon: m.icon,
      score,
      trend: trendDirection(trendRow, sample),
      sampleCount: sample,
      classification: pickLatestClassification(results, m.canonicalKey),
    };
  });

  const scored = tiles.filter((t): t is WellnessTile & { score: number } => t.score !== null);
  const composite =
    scored.length > 0 ? Math.round(scored.reduce((a, t) => a + t.score, 0) / scored.length) : null;

  // Composite trend: majority direction across scored tiles (ignoring insufficient).
  const dirs = scored.map((t) => t.trend).filter((d) => d !== "insufficient_data");
  let trend: WellnessTrend = "insufficient_data";
  let delta: number | null = null;
  if (dirs.length > 0) {
    const ups = dirs.filter((d) => d === "up").length;
    const downs = dirs.filter((d) => d === "down").length;
    if (ups > downs) trend = "up";
    else if (downs > ups) trend = "down";
    else trend = "flat";
    delta = ups - downs;
  }

  return {
    composite,
    trend,
    delta,
    daysLogged: daysCovered,
    tiles,
    hasData: scored.length > 0,
  };
}

/* =============================================================== daily ===== */

export type WellnessDailyRow = {
  canonical_key: string;
  log_date: string;
  classification_label: string | null;
};

export type WellnessDayStatus = "good" | "okay" | "bad" | null;

export type WellnessDay = {
  date: string; // YYYY-MM-DD
  status: WellnessDayStatus;
  label: string; // "Mon" / "Tue" ...
};

/** Why a metric tile is empty — drives the inline prompt copy. */
export type WellnessEmptyReason = "no_target" | "untracked" | null;

/**
 * Classify a day's quantitative total against the user's target.
 * Returns `null` when nothing was logged or no target exists — never "bad".
 */
export function classifyDailyTotal(
  metric: WellnessMetricKey,
  total: number | null | undefined,
  target: number | null | undefined,
  nutritionGoal: NutritionGoal = DEFAULT_NUTRITION_GOAL,
): WellnessDayStatus {
  if (total == null || total <= 0) return null;
  if (target == null || target <= 0) return null;
  const ratio = total / target;
  if (metric === "nutrition") {
    // Goal-aware bands. Under-eating is bad below 70% regardless of goal.
    if (ratio < 0.7) return "bad";
    if (nutritionGoal === "lose") {
      if (ratio <= 0.8) return "okay";
      if (ratio <= 1.0) return "good";
      if (ratio <= 1.2) return "okay";
      return "bad";
    }
    if (nutritionGoal === "gain") {
      if (ratio < 1.0) return "okay";
      if (ratio <= 1.2) return "good";
      if (ratio <= 1.4) return "okay";
      return "bad";
    }
    // maintain
    if (ratio < 0.9) return "okay";
    if (ratio <= 1.1) return "good";
    if (ratio <= 1.3) return "okay";
    return "bad";
  }
  // Hydration / activity: more is better. At or above 80% of target is green
  // (no upper cap — going over your activity target stays green). 40–80%
  // amber; below 40% red.
  if (ratio >= 0.8) return "good";
  if (ratio >= 0.4) return "okay";
  return "bad";
}

const WELLNESS_CANONICAL: Record<WellnessMetricKey, string> = {
  hydration: "wellness.hydration",
  nutrition: "wellness.nutrition",
  activity: "wellness.activity",
  mood: "wellness.mood",
};

const DOW_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function normaliseStatus(label: string | null): WellnessDayStatus {
  if (!label) return null;
  const v = label.toLowerCase().trim();
  if (["good", "great", "high", "strong"].includes(v)) return "good";
  if (["okay", "ok", "fine", "medium", "moderate"].includes(v)) return "okay";
  if (["bad", "poor", "low", "weak"].includes(v)) return "bad";
  return null;
}

/**
 * Build the last `days` days for a given wellness metric, padded with null
 * for missing days. Most-recent classification per day wins.
 */
export function selectWellnessDaily(
  rows: WellnessDailyRow[],
  metric: WellnessMetricKey,
  days = 7,
  tz?: string | null,
): WellnessDay[] {
  const canonical = WELLNESS_CANONICAL[metric];
  const today = todayIsoInZone(tz);
  // Map of date → latest classification for this metric
  const byDate = new Map<string, string | null>();
  for (const row of rows) {
    if (row.canonical_key !== canonical) continue;
    // rows arrive ordered ascending; later writes overwrite same-date entries
    byDate.set(row.log_date, row.classification_label);
  }
  // Hydration/nutrition/activity are objectively trackable — if a past day
  // has no log at all, flip it to "bad" so the user feels the missed day
  // instead of seeing a neutral grey dot. Today stays grey (the day isn't
  // over). Mood is self-reported, so a missing day stays grey.
  const flipMissingToBad = metric !== "mood";
  const out: WellnessDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = shiftIsoDate(today, -i);
    let status = normaliseStatus(byDate.get(date) ?? null);
    if (status === null && flipMissingToBad && date < today) {
      status = "bad";
    }
    const dt = new Date(date + "T00:00:00Z");
    const label = DOW_LABELS[dt.getUTCDay()];
    out.push({ date, status, label });
  }
  return out;
}

export function summarizeWellnessCounts(series: WellnessDay[]): {
  good: number;
  okay: number;
  bad: number;
  tracked: number;
} {
  let good = 0,
    okay = 0,
    bad = 0;
  for (const d of series) {
    if (d.status === "good") good++;
    else if (d.status === "okay") okay++;
    else if (d.status === "bad") bad++;
  }
  return { good, okay, bad, tracked: good + okay + bad };
}
