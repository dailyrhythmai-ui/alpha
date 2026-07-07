import type { AnalyticsInsight, AnalyticsResultRow } from "./types";

/** Index insights by each result id they cite via source_result_ids. */
export function indexInsightsByResultId(
  insights: AnalyticsInsight[] | null | undefined,
): Map<string, AnalyticsInsight[]> {
  const map = new Map<string, AnalyticsInsight[]>();
  if (!insights?.length) return map;
  for (const ins of insights) {
    const ids = (ins.source_result_ids ?? []) as string[];
    for (const id of ids) {
      if (!id) continue;
      const list = map.get(id) ?? [];
      list.push(ins);
      map.set(id, list);
    }
  }
  return map;
}

/** Pick the newest explanation that cites a given result row, if any. */
export function insightForRow(
  row: AnalyticsResultRow | null | undefined,
  index: Map<string, AnalyticsInsight[]>,
): AnalyticsInsight | null {
  if (!row) return null;
  const matches = index.get(row.id);
  if (!matches?.length) return null;
  return [...matches].sort((a, b) =>
    (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at),
  )[0];
}

/** Resolve full result rows for an insight's `source_result_ids`. */
export function resultsForInsight(
  insight: AnalyticsInsight | null | undefined,
  results: AnalyticsResultRow[] | null | undefined,
): AnalyticsResultRow[] {
  if (!insight || !results?.length) return [];
  const ids = new Set((insight.source_result_ids ?? []) as string[]);
  if (ids.size === 0) return [];
  return results.filter((r) => ids.has(r.id));
}

/**
 * Section-trend insight resolver. Used by `TrendPulsePopover` to keep the
 * popover useful even when no insight cites the headline trend row by id.
 *
 * Order:
 *   1. exact-id match against `source_result_ids` (preferred),
 *   2. else newest insight whose `metadata.analytics_key` equals the row's
 *      `analytics_key`,
 *   3. else null.
 */
export function insightForSectionTrend(
  row: AnalyticsResultRow | null | undefined,
  insights: AnalyticsInsight[] | null | undefined,
): AnalyticsInsight | null {
  if (!row) return null;
  const idx = indexInsightsByResultId(insights);
  const exact = insightForRow(row, idx);
  if (exact && hasBody(exact)) return exact;
  if (!insights?.length) return null;
  const sameKey = insights.filter((ins) => {
    const meta = (ins.metadata ?? {}) as Record<string, unknown>;
    return typeof meta.analytics_key === "string" && meta.analytics_key === row.analytics_key;
  });
  const sorted = [...sameKey].sort((a, b) =>
    (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at),
  );
  // Prefer an insight that actually has a written body; fall back to the
  // newest one even if empty (lets the panel synthesise from the result row).
  const withBody = sorted.find(hasBody);
  if (withBody) return withBody;
  if (exact) return exact;
  return sorted[0] ?? null;
}

function hasBody(ins: AnalyticsInsight): boolean {
  const text = (ins.body ?? ins.summary ?? "").trim();
  return text.length > 0;
}