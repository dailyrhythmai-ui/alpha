import type { AnalyticsInsight, AnalyticsResultRow } from "./types";
import { byType, latestPerKey, prettyKey, strengthLabel } from "./curate";
import { deriveSectionKey, insightMatchesSection } from "./sectionMeta";

export type SectionTrendSummary = {
  current: number | null;
  previous: number | null;
  direction: "up" | "down" | "flat" | "insufficient_data";
  detail_text: string | null;
  source: AnalyticsResultRow | null;
};

export type SectionStats = {
  /** Latest observed numeric value (any analytics_key in the section). */
  latest: number | null;
  /** Mean across all trend rows in the section. */
  mean: number | null;
  sampleCount: number;
  classification: { label: string; key: string } | null;
};

function rowsForSection(rows: AnalyticsResultRow[], sectionKey: string): AnalyticsResultRow[] {
  return rows.filter((r) => deriveSectionKey(r) === sectionKey);
}

/**
 * Pick the "headline" trend for a section: the latest trend row with the
 * highest sample_count. Use its current/previous mean if available, else
 * fall back to deriving previous from a sibling row in the previous window.
 */
export function sectionTrend(rows: AnalyticsResultRow[], sectionKey: string): SectionTrendSummary {
  const trends = latestPerKey(byType(rowsForSection(rows, sectionKey), "trend"));
  if (trends.length === 0) {
    return {
      current: null,
      previous: null,
      direction: "insufficient_data",
      detail_text: null,
      source: null,
    };
  }
  trends.sort((a, b) => (b.sample_count ?? 0) - (a.sample_count ?? 0));
  const head = trends[0];
  const current =
    typeof head.value_numeric === "number" ? head.value_numeric : (head.value_json?.mean ?? null);
  // Look for a same-key row from the previous comparable window
  const prevWindow = byType(rowsForSection(rows, sectionKey), "trend")
    .filter((r) => r.analytics_key === head.analytics_key && r.window_end < head.window_start)
    .sort((a, b) => b.window_end.localeCompare(a.window_end))[0];
  const previous = prevWindow
    ? typeof prevWindow.value_numeric === "number"
      ? prevWindow.value_numeric
      : (prevWindow.value_json?.mean ?? null)
    : null;
  const dir = (head.direction as SectionTrendSummary["direction"]) ?? "flat";
  return {
    current: typeof current === "number" ? current : null,
    previous: typeof previous === "number" ? previous : null,
    direction: dir,
    detail_text: head.value_text ?? null,
    source: head,
  };
}

export function sectionStats(rows: AnalyticsResultRow[], sectionKey: string): SectionStats {
  const sectionRows = rowsForSection(rows, sectionKey);
  const trends = latestPerKey(byType(sectionRows, "trend"));
  const means = trends
    .map((r) => (typeof r.value_json?.mean === "number" ? r.value_json.mean : null))
    .filter((v): v is number => typeof v === "number");
  const mean = means.length ? means.reduce((a, b) => a + b, 0) / means.length : null;
  const sampleCount = sectionRows.reduce((acc, r) => acc + (r.sample_count ?? 0), 0);
  const classifications = latestPerKey(byType(sectionRows, "classification"));
  classifications.sort((a, b) => (a.classification_rank ?? 99) - (b.classification_rank ?? 99));
  const classification = classifications[0]?.classification_label
    ? { label: classifications[0].classification_label!, key: classifications[0].analytics_key }
    : null;
  // Latest single observed numeric (latest trend's mean by computed_at).
  const latestRow = trends.sort((a, b) => b.computed_at.localeCompare(a.computed_at))[0] ?? null;
  const latest = latestRow
    ? typeof latestRow.value_numeric === "number"
      ? latestRow.value_numeric
      : (latestRow.value_json?.mean ?? null)
    : null;
  return { latest: typeof latest === "number" ? latest : null, mean, sampleCount, classification };
}

export function sectionRelationships(
  rows: AnalyticsResultRow[],
  sectionKey: string,
): AnalyticsResultRow[] {
  const seen = new Set<string>();
  return byType(rows, "relationship")
    .filter(
      (r) =>
        deriveSectionKey(r) === sectionKey ||
        (r.related_canonical_key ?? "").toLowerCase().startsWith(sectionKey),
    )
    .filter((r) => Math.abs(r.strength ?? 0) >= 0.3 && (r.sample_count ?? 0) >= 5)
    .sort((a, b) => Math.abs(b.strength ?? 0) - Math.abs(a.strength ?? 0))
    .filter((r) => {
      const key = [r.analytics_key, r.related_analytics_key ?? ""].sort().join("⇄");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}

export function sectionFrequencies(
  rows: AnalyticsResultRow[],
  sectionKey: string,
): AnalyticsResultRow[] {
  return latestPerKey(byType(rowsForSection(rows, sectionKey), "frequency"))
    .filter((r) => Array.isArray(r.value_json?.counts) && (r.value_json?.counts?.length ?? 0) > 0)
    .slice(0, 3);
}

export function sectionDistributions(
  rows: AnalyticsResultRow[],
  sectionKey: string,
): AnalyticsResultRow[] {
  return latestPerKey(byType(rowsForSection(rows, sectionKey), "distribution")).filter(
    (r) => Array.isArray(r.value_json?.buckets) && (r.value_json?.buckets?.length ?? 0) > 0,
  );
}

export function sectionInsights(
  insights: AnalyticsInsight[],
  sectionKey: string,
): AnalyticsInsight[] {
  return insights
    .filter((i) => insightMatchesSection(i, sectionKey))
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0));
}

export function sectionUsedInsightIds(
  insights: AnalyticsInsight[],
  sectionKeys: string[],
): Set<string> {
  const used = new Set<string>();
  for (const i of insights) {
    if (sectionKeys.some((k) => insightMatchesSection(i, k))) used.add(i.id);
  }
  return used;
}

export function relationshipPhrase(r: AnalyticsResultRow): string {
  const a = prettyKey(r.analytics_key);
  const b = prettyKey(r.related_analytics_key ?? "");
  const s = r.strength ?? 0;
  const sign = s >= 0 ? "appeared together" : "moved opposite";
  const tag = strengthLabel(r.strength);
  return `${a} × ${b}, ${tag} (${sign})`;
}

export function formatNumber(v: number | null, digits = 1): string {
  if (v === null || !Number.isFinite(v)) return ",";
  if (Math.abs(v - Math.round(v)) < 1e-9) return `${Math.round(v)}`;
  return v.toFixed(digits);
}
