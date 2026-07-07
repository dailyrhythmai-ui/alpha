import type { AnalyticsBundle } from "@/server/features/analytics/analytics.functions";

export type AnalyticsInsight = AnalyticsBundle["insights"][number];
export type AnalyticsResultRow = AnalyticsBundle["results"][number];
export type AnalyticsObservationsSummary = AnalyticsBundle["observations_summary"];

export type ResultGroup = {
  result_type: string;
  rows: AnalyticsResultRow[];
};

export function groupResultsByType(rows: AnalyticsResultRow[]): ResultGroup[] {
  const map = new Map<string, AnalyticsResultRow[]>();
  for (const row of rows) {
    const key = row.result_type ?? "other";
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([result_type, rows]) => ({ result_type, rows }));
}
