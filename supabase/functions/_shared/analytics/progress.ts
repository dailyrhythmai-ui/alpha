// Progress-domain analytics: trend / distribution / frequency / classification /
// engagement / within-domain relationships → analytics_results.
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import type { ObservationRow, WindowType } from "./types.ts";
import { avg, groupBy, isoDate, linearSlope, pearson } from "./math.ts";

export const RELATIONSHIP_MIN_SAMPLES = 7;
export const DEFAULT_WINDOW: WindowType = "rolling_30d";
export const WINDOW_DAYS: Record<WindowType, number> = {
  rolling_7d: 7,
  rolling_30d: 30,
  rolling_90d: 90,
};

export function dailyMean(rows: ObservationRow[]): Map<string, number> {
  const buckets = new Map<string, number[]>();
  for (const r of rows) {
    const v = r.normalized_value ?? r.numeric_value;
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const arr = buckets.get(r.log_date) ?? [];
    arr.push(v);
    buckets.set(r.log_date, arr);
  }
  const out = new Map<string, number>();
  for (const [d, arr] of buckets.entries()) out.set(d, avg(arr));
  return out;
}

// For "count"-style metrics, multiple rows on the same day should sum
// (e.g. 5 prg_water_glasses rows = 5 glasses) instead of averaging.
// Returns daily totals using the raw numeric_value (un-normalized).
function dailyAggregate(rows: ObservationRow[]): Map<string, number> {
  const isCount = rows.some((r) => r.signal_type === "count");
  if (!isCount) return dailyMean(rows);
  const buckets = new Map<string, number>();
  for (const r of rows) {
    const v = typeof r.numeric_value === "number" ? r.numeric_value : null;
    if (v === null || !Number.isFinite(v)) continue;
    buckets.set(r.log_date, (buckets.get(r.log_date) ?? 0) + v);
  }
  return buckets;
}

export function baseResult(a: any) {
  return {
    organisation_id: a.org,
    user_id: a.user,
    result_type: a.result_type,
    result_key: a.result_key,
    result_label: a.result_label,
    analytics_key: a.analytics_key,
    canonical_key: a.canonical_key,
    signal_type: a.signal_type,
    related_analytics_key: a.related_analytics_key ?? null,
    related_canonical_key: a.related_canonical_key ?? null,
    related_signal_type: a.related_signal_type ?? null,
    window_type: a.window_type,
    window_start: a.window_start,
    window_end: a.window_end,
    day_part: a.day_part ?? null,
    value_numeric: a.value_numeric ?? null,
    value_text: a.value_text ?? null,
    value_json: a.value_json ?? {},
    classification_key: a.classification_key ?? null,
    classification_label: a.classification_label ?? null,
    classification_rank: a.classification_rank ?? null,
    sample_count: a.sample_count,
    strength: a.strength ?? null,
    direction: a.direction ?? null,
    source_observation_ids: a.source_observation_ids,
    evidence_json: {},
    status: "active",
    computed_at: new Date().toISOString(),
    // Stamp progress attribution so downstream insight code sees consistent
    // source_domain / agent_key inputs and dedupe_key composition is symmetric
    // with the agent spine.
    source_domain: a.source_domain ?? "progress",
    related_source_domain: a.related_source_domain ?? null,
    relationship_scope: a.relationship_scope ?? "within_domain",
    agent_key: a.agent_key ?? null,
  };
}

export async function recomputeAnalytics(
  admin: SupabaseClient,
  input: { userId: string; organisationId: string; window?: WindowType },
): Promise<{ written: number }> {
  const window = input.window ?? DEFAULT_WINDOW;
  const days = WINDOW_DAYS[window];
  const today = new Date();
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const window_start = isoDate(start);
  const window_end = isoDate(today);

  const { data: obs, error } = await admin
    .from("analytics_observations")
    .select(
      "id, organisation_id, user_id, analytics_key, analytics_label, canonical_key, signal_type, value_type, log_date, numeric_value, normalized_value, category_value, tag_values, classification_key, classification_label, classification_rank, source_domain, agent_key",
    )
    .eq("user_id", input.userId)
    .eq("organisation_id", input.organisationId)
    .gte("log_date", window_start)
    .lte("log_date", window_end);
  if (error) throw new Error(`recompute: load observations failed: ${error.message}`);
  if (!obs?.length) return { written: 0 };

  const observations = obs as ObservationRow[];
  // Group by (analytics_key, source_domain, agent_key) so two agents that
  // happen to share the same canonical key still get separate results rows.
  const byKey = groupBy(
    observations,
    (o) => `${o.analytics_key}|${o.source_domain ?? "progress"}|${o.agent_key ?? ""}`,
  );
  const results: any[] = [];

  for (const [groupKey, rows] of byKey.entries()) {
    const analytics_key = groupKey.split("|")[0];
    // For count metrics, build a per-day total series so trends reflect
    // daily totals (sum) instead of per-row averages.
    const isCount = rows.some((r) => r.signal_type === "count");
    const dailySeries = isCount ? Array.from(dailyAggregate(rows).values()) : null;
    const numeric = dailySeries ?? rows
      .map((r) => r.normalized_value ?? r.numeric_value)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const first = rows[0];
    const attribution = {
      source_domain: first.source_domain ?? "progress",
      agent_key: first.agent_key ?? null,
    };

    if (numeric.length >= 2) {
      const mean = avg(numeric);
      const slope = linearSlope(numeric);
      const direction = slope > 0.01 ? "up" : slope < -0.01 ? "down" : "flat";
      results.push(
        baseResult({
          org: first.organisation_id,
          user: first.user_id,
          result_type: "trend",
          result_key: `trend:${analytics_key}:${attribution.source_domain}:${attribution.agent_key ?? ""}:${window}`,
          result_label: `Trend: ${first.analytics_label ?? analytics_key}`,
          analytics_key,
          canonical_key: first.canonical_key,
          signal_type: first.signal_type,
          window_type: window,
          window_start,
          window_end,
          value_numeric: mean,
          value_json: { mean, slope, direction, n: numeric.length },
          sample_count: numeric.length,
          direction,
          source_observation_ids: rows.map((r) => r.id),
          ...attribution,
        }),
      );
      const buckets = [0, 0, 0, 0, 0];
      for (const v of numeric) {
        const i = Math.min(4, Math.max(0, Math.floor(v * 5)));
        buckets[i]++;
      }
      results.push(
        baseResult({
          org: first.organisation_id,
          user: first.user_id,
          result_type: "distribution",
          result_key: `distribution:${analytics_key}:${attribution.source_domain}:${attribution.agent_key ?? ""}:${window}`,
          result_label: `Distribution: ${first.analytics_label ?? analytics_key}`,
          analytics_key,
          canonical_key: first.canonical_key,
          signal_type: first.signal_type,
          window_type: window,
          window_start,
          window_end,
          value_json: { buckets, total: numeric.length },
          sample_count: numeric.length,
          source_observation_ids: rows.map((r) => r.id),
          ...attribution,
        }),
      );
    }

    const cats = rows.map((r) => r.category_value).filter((c): c is string => !!c);
    if (cats.length) {
      const counts: Record<string, number> = {};
      for (const c of cats) counts[c] = (counts[c] ?? 0) + 1;
      results.push(
        baseResult({
          org: first.organisation_id,
          user: first.user_id,
          result_type: "frequency",
          result_key: `frequency:${analytics_key}:${attribution.source_domain}:${attribution.agent_key ?? ""}:${window}`,
          result_label: `Frequency: ${first.analytics_label ?? analytics_key}`,
          analytics_key,
          canonical_key: first.canonical_key,
          signal_type: first.signal_type,
          window_type: window,
          window_start,
          window_end,
          value_json: { counts, total: cats.length },
          sample_count: cats.length,
          source_observation_ids: rows.map((r) => r.id),
          ...attribution,
        }),
      );
    }

    const tagRows = rows.filter((r) => r.tag_values?.length);
    if (tagRows.length) {
      const counts: Record<string, number> = {};
      for (const r of tagRows) for (const t of r.tag_values!) counts[t] = (counts[t] ?? 0) + 1;
      results.push(
        baseResult({
          org: first.organisation_id,
          user: first.user_id,
          result_type: "frequency",
          result_key: `frequency:tags:${analytics_key}:${attribution.source_domain}:${attribution.agent_key ?? ""}:${window}`,
          result_label: `Tag frequency: ${first.analytics_label ?? analytics_key}`,
          analytics_key,
          canonical_key: first.canonical_key,
          signal_type: first.signal_type,
          window_type: window,
          window_start,
          window_end,
          value_json: { counts, total: tagRows.length, kind: "tags" },
          sample_count: tagRows.length,
          source_observation_ids: tagRows.map((r) => r.id),
          ...attribution,
        }),
      );
    }

    const latestClassified = [...rows]
      .filter((r) => r.classification_key)
      .sort((a, b) => (a.log_date < b.log_date ? 1 : -1))[0];
    if (latestClassified) {
      results.push(
        baseResult({
          org: first.organisation_id,
          user: first.user_id,
          result_type: "classification",
          result_key: `classification:${analytics_key}:${attribution.source_domain}:${attribution.agent_key ?? ""}:${window}`,
          result_label: `Current classification: ${first.analytics_label ?? analytics_key}`,
          analytics_key,
          canonical_key: first.canonical_key,
          signal_type: first.signal_type,
          window_type: window,
          window_start,
          window_end,
          classification_key: latestClassified.classification_key,
          classification_label: latestClassified.classification_label,
          classification_rank: latestClassified.classification_rank,
          value_text: latestClassified.classification_label,
          sample_count: rows.length,
          source_observation_ids: [latestClassified.id],
          ...attribution,
        }),
      );
    }
  }

  const distinctDays = new Set(observations.map((o) => o.log_date)).size;
  results.push(
    baseResult({
      org: input.organisationId,
      user: input.userId,
      result_type: "engagement",
      result_key: `engagement:${window}`,
      result_label: "Engagement",
      analytics_key: "engagement",
      canonical_key: "engagement.days_logged",
      signal_type: "count",
      window_type: window,
      window_start,
      window_end,
      value_numeric: distinctDays,
      value_json: {
        days_logged: distinctDays,
        window_days: days,
        completion_rate: distinctDays / days,
      },
      sample_count: observations.length,
      source_observation_ids: [],
    }),
  );

  // Per-agent engagement. Each agent_key that wrote at least one
  // observation in the window gets its own engagement result with key
  // `agent.<agent_key>.engagement` (generic naming so habit/wake/meditation
  // surface the same shape Aria/support used to under `support.*.engagement`).
  const byAgent = new Map<string, Set<string>>();
  for (const o of observations) {
    const ak = o.agent_key ?? null;
    if (!ak) continue;
    const s = byAgent.get(ak) ?? new Set<string>();
    s.add(o.log_date);
    byAgent.set(ak, s);
  }
  for (const [agent_key, days_set] of byAgent.entries()) {
    const n = days_set.size;
    results.push(
      baseResult({
        org: input.organisationId,
        user: input.userId,
        result_type: "engagement",
        result_key: `engagement:agent:${agent_key}:${window}`,
        result_label: `Agent engagement (${agent_key})`,
        analytics_key: `agent.${agent_key}.engagement`,
        canonical_key: "agent.engagement.days_logged",
        signal_type: "count",
        window_type: window,
        window_start,
        window_end,
        value_numeric: n,
        value_json: {
          days_logged: n,
          window_days: days,
          completion_rate: n / days,
          agent_key,
        },
        sample_count: n,
        source_observation_ids: [],
        agent_key,
      }),
    );
  }

  const numericKeys = Array.from(byKey.entries())
    .filter(([, rows]) =>
      rows.some((r) => typeof (r.normalized_value ?? r.numeric_value) === "number"),
    )
    .map(([k]) => k)
    .sort();

  for (let i = 0; i < numericKeys.length; i++) {
    for (let j = i + 1; j < numericKeys.length; j++) {
      const aGroup = numericKeys[i];
      const bGroup = numericKeys[j];
      const aKey = aGroup.split("|")[0];
      const bKey = bGroup.split("|")[0];
      const aRows = byKey.get(aGroup)!;
      const bRows = byKey.get(bGroup)!;
      const aMap = dailyAggregate(aRows);
      const bMap = dailyAggregate(bRows);
      const sharedDates = [...aMap.keys()].filter((d) => bMap.has(d));
      if (sharedDates.length < RELATIONSHIP_MIN_SAMPLES) continue;
      const xs = sharedDates.map((d) => aMap.get(d)!);
      const ys = sharedDates.map((d) => bMap.get(d)!);
      const r = pearson(xs, ys);
      if (r === null) continue;
      const aFirst = aRows[0];
      const bFirst = bRows[0];
      const direction = r > 0.05 ? "positive" : r < -0.05 ? "negative" : "neutral";
      // Cross-domain when the two metrics belong to different agent lanes.
      const aDomain = aFirst.source_domain ?? "progress";
      const bDomain = bFirst.source_domain ?? "progress";
      const crossDomain = aDomain !== bDomain;
      results.push(
        baseResult({
          org: input.organisationId,
          user: input.userId,
          result_type: "relationship",
          result_key: `relationship:${aGroup}::${bGroup}:${window}`,
          result_label: `${aFirst.analytics_label ?? aKey} appeared alongside ${bFirst.analytics_label ?? bKey}`,
          analytics_key: aKey,
          canonical_key: aFirst.canonical_key,
          signal_type: aFirst.signal_type,
          related_analytics_key: bKey,
          related_canonical_key: bFirst.canonical_key,
          related_signal_type: bFirst.signal_type,
          window_type: window,
          window_start,
          window_end,
          strength: Math.abs(r),
          direction,
          value_numeric: r,
          value_json: {
            method: "pearson",
            r,
            pairs: sharedDates.length,
            x_mean: avg(xs),
            y_mean: avg(ys),
            note: "association only, not causal",
          },
          sample_count: sharedDates.length,
          source_observation_ids: [...aRows.map((o) => o.id), ...bRows.map((o) => o.id)],
          source_domain: aDomain,
          related_source_domain: bDomain,
          agent_key: aFirst.agent_key ?? null,
          relationship_scope: crossDomain ? "cross_domain" : "within_domain",
        }),
      );
    }
  }

  if (!results.length) return { written: 0 };
  const { error: upErr } = await admin.from("analytics_results").upsert(results, {
    onConflict:
      "organisation_id,user_id,result_type,result_key,window_type,window_start,window_end",
  });
  if (upErr) throw new Error(`recompute: upsert results failed: ${upErr.message}`);
  return { written: results.length };
}
