import type { AnalyticsResultRow, AnalyticsInsight } from "./types";

/**
 * Generic curation helpers for the analytics page.
 *
 * These helpers MUST stay domain-agnostic: never reference specific
 * canonical_keys, signal types, or labels (sleep, mood, hydration, ...).
 * They operate purely on the structural fields the engine guarantees.
 */

export const DEFAULT_MIN_SAMPLE = 5;
export const RELATIONSHIP_MIN_SAMPLE = 7;
export const RELATIONSHIP_MIN_STRENGTH = 0.3;

export function byType(rows: AnalyticsResultRow[], type: string): AnalyticsResultRow[] {
  return rows.filter((r) => r.result_type === type);
}

/** Latest row per analytics_key (by computed_at desc). */
export function latestPerKey(rows: AnalyticsResultRow[]): AnalyticsResultRow[] {
  const map = new Map<string, AnalyticsResultRow>();
  for (const r of rows) {
    const prev = map.get(r.analytics_key);
    if (!prev || r.computed_at > prev.computed_at) map.set(r.analytics_key, r);
  }
  return Array.from(map.values());
}

export function curateEngagement(rows: AnalyticsResultRow[]): AnalyticsResultRow | null {
  const list = latestPerKey(byType(rows, "engagement"));
  if (list.length === 0) return null;
  // Prefer rolling_30d, else widest window
  const order = ["rolling_30d", "rolling_7d", "rolling_90d"];
  list.sort((a, b) => order.indexOf(a.window_type) - order.indexOf(b.window_type));
  return list[0];
}

export function curateClassifications(rows: AnalyticsResultRow[]): AnalyticsResultRow[] {
  return latestPerKey(byType(rows, "classification"))
    .filter((r) => r.classification_label)
    .sort((a, b) => (b.sample_count ?? 0) - (a.sample_count ?? 0));
}

export function curateTrends(
  rows: AnalyticsResultRow[],
  opts: { minSample?: number; max?: number } = {},
): AnalyticsResultRow[] {
  const min = opts.minSample ?? DEFAULT_MIN_SAMPLE;
  return latestPerKey(byType(rows, "trend"))
    .filter((r) => (r.sample_count ?? 0) >= min)
    .filter((r) => r.direction && r.direction !== "flat")
    .sort((a, b) => Math.abs(slopeOf(b)) - Math.abs(slopeOf(a)))
    .slice(0, opts.max ?? 6);
}

function slopeOf(r: AnalyticsResultRow): number {
  const v = r.value_json?.slope;
  return typeof v === "number" ? v : 0;
}

export function curateRelationships(
  rows: AnalyticsResultRow[],
  opts: { minSample?: number; minStrength?: number; max?: number } = {},
): AnalyticsResultRow[] {
  const minN = opts.minSample ?? RELATIONSHIP_MIN_SAMPLE;
  const minS = opts.minStrength ?? RELATIONSHIP_MIN_STRENGTH;
  // Dedupe undirected pairs (a<->b)
  const seen = new Set<string>();
  return byType(rows, "relationship")
    .filter((r) => (r.sample_count ?? 0) >= minN)
    .filter((r) => Math.abs(r.strength ?? 0) >= minS)
    .sort((a, b) => Math.abs(b.strength ?? 0) - Math.abs(a.strength ?? 0))
    .filter((r) => {
      const key = [r.analytics_key, r.related_analytics_key ?? ""].sort().join("⇄");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, opts.max ?? 5);
}

export function curateFrequencies(
  rows: AnalyticsResultRow[],
  opts: { max?: number } = {},
): AnalyticsResultRow[] {
  return latestPerKey(byType(rows, "frequency"))
    .filter((r) => Array.isArray(r.value_json?.counts) && (r.value_json?.counts?.length ?? 0) > 0)
    .sort((a, b) => (b.sample_count ?? 0) - (a.sample_count ?? 0))
    .slice(0, opts.max ?? 4);
}

export function curateDistributions(rows: AnalyticsResultRow[]): AnalyticsResultRow[] {
  return latestPerKey(byType(rows, "distribution")).filter(
    (r) => Array.isArray(r.value_json?.buckets) && (r.value_json?.buckets?.length ?? 0) > 0,
  );
}

export function topInsights(insights: AnalyticsInsight[], max = 5): AnalyticsInsight[] {
  return [...insights]
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0))
    .slice(0, max);
}

export function strengthLabel(strength: number | null): string {
  const s = Math.abs(strength ?? 0);
  if (s >= 0.7) return "strong";
  if (s >= 0.5) return "moderate";
  return "mild";
}

export function prettyKey(key: string): string {
  // canonical_key is dot-separated: "sleep.duration_hours" → "Sleep duration hours"
  // analytics_key uses dots too. Keep generic — strip namespaces and humanise.
  const last = key.split(".").pop() ?? key;
  return last.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resultDisplayLabel(r: AnalyticsResultRow): string {
  return r.result_label ?? prettyKey(r.analytics_key);
}

export function relatedDisplayLabel(r: AnalyticsResultRow): string {
  return prettyKey(r.related_analytics_key ?? "");
}
