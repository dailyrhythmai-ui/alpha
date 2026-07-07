// Domain-agnostic deterministic insights generator.
// Iterates analytics_results from every domain → analytics_insights, carrying
// attribution (source_domain, agent_key, relationship_scope) into both the
// row and its dedupe_key.
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import type { WindowType } from "./types.ts";
import { isoDate } from "./math.ts";
import { DEFAULT_WINDOW, WINDOW_DAYS } from "./progress.ts";

function classifSeverity(rank: number | null): "positive" | "neutral" | "warning" | "critical" {
  if (rank === null) return "neutral";
  if (rank >= 3) return "critical";
  if (rank === 2) return "warning";
  return "positive";
}

/** Humanise an analytics_key like `work.arrived_on_time` → "arrived on time". */
function humanLabel(key: string): string {
  const last = key.split(".").pop() ?? key;
  return last.replace(/[._-]+/g, " ").toLowerCase();
}

/**
 * Per-signal-type trend copy. Replaces robotic "Across N entries the average
 * was 0.85" with sentences that actually read like English.
 */
function renderTrendCopy(input: {
  agentPrefix: string;
  label: string;
  analyticsKey: string;
  signalType: string | null;
  direction: string;
  isFlat: boolean;
  n: number;
  mean: number | null;
}): { title: string; body: string } {
  const { agentPrefix, label, signalType, direction, isFlat, n, mean } = input;
  const titleHead = `${agentPrefix}${label}`;
  const dirWord = direction === "up" ? "rising" : direction === "down" ? "easing" : "steady";

  switch (signalType) {
    case "behaviour": {
      // Boolean rate. mean ∈ [0,1] is share of yes-days.
      const pct = mean !== null ? Math.round(mean * 100) : null;
      const hits = mean !== null ? Math.round(mean * n) : null;
      const title = isFlat
        ? `${titleHead} held steady this week`
        : `${titleHead} is ${dirWord} this week`;
      const body =
        hits !== null && pct !== null
          ? `You hit ${label} on ${hits} of ${n} day${n === 1 ? "" : "s"} this week (${pct}%).`
          : `Logged across ${n} day${n === 1 ? "" : "s"} this week.`;
      return { title, body };
    }
    case "adherence": {
      // Habit / routine completion. mean ∈ [0,1] = average completion rate
      // across the window (done=1, partial=0.5, not_done=0).
      const pct = mean !== null ? Math.round(mean * 100) : null;
      const title = isFlat
        ? `${titleHead} held steady this week`
        : `${titleHead} is ${direction === "up" ? "picking up" : direction === "down" ? "slipping" : "steady"} this week`;
      const body =
        pct !== null
          ? `You stuck with ${label} ${pct}% of the time across ${n} logged day${n === 1 ? "" : "s"}.`
          : `Logged across ${n} day${n === 1 ? "" : "s"} this week.`;
      return { title, body };
    }
    case "tone": {
      // Categorical score: mean is the average rank, lower is better in this
      // codebase. Keep it qualitative so users don't have to interpret a number.
      const title = isFlat
        ? `${titleHead} stayed consistent this week`
        : `${titleHead} is trending ${direction === "up" ? "better" : direction === "down" ? "softer" : "steady"} this week`;
      const body = `Logged across ${n} day${n === 1 ? "" : "s"} — see the daily strip above for the run.`;
      return { title, body };
    }
    case "count":
    case "quantity": {
      const avg = mean !== null ? formatAvg(mean) : null;
      const title = isFlat
        ? `${titleHead} held steady this week`
        : `${titleHead} is ${dirWord} this week`;
      const body = avg
        ? `You averaged ${avg} per day across ${n} logged day${n === 1 ? "" : "s"}.`
        : `Logged across ${n} day${n === 1 ? "" : "s"} this week.`;
      return { title, body };
    }
    case "time": {
      // mean here is typically minutes from target; positive = late.
      const minutes = mean !== null ? Math.round(Math.abs(mean)) : null;
      const dir = mean !== null ? (mean < 0 ? "early" : "late") : null;
      const title = isFlat
        ? `${titleHead} held to your target this week`
        : `${titleHead} drifted ${direction === "up" ? "later" : direction === "down" ? "earlier" : "around"} this week`;
      const body =
        minutes !== null && dir !== null && minutes >= 1
          ? `You averaged ${minutes} min ${dir} of your target across ${n} day${n === 1 ? "" : "s"}.`
          : `Logged across ${n} day${n === 1 ? "" : "s"} this week.`;
      return { title, body };
    }
    default: {
      const avg = mean !== null ? formatAvg(mean) : null;
      const title = isFlat
        ? `${titleHead} held steady this week`
        : `${titleHead} is ${dirWord} this week`;
      const body = avg
        ? `Averaged ${avg} across ${n} logged day${n === 1 ? "" : "s"} this week.`
        : `Logged across ${n} day${n === 1 ? "" : "s"} this week.`;
      return { title, body };
    }
  }
}

function formatAvg(v: number): string {
  if (Math.abs(v) >= 100) return Math.round(v).toString();
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2).replace(/\.?0+$/, "");
}

function insightRow(a: any) {
  const sourceDomain = a.source_domain ?? "progress";
  const relationshipScope = a.relationship_scope ?? "within_domain";
  const agentKey = a.agent_key ?? null;
  // Full attribution in dedupe_key so progress, support, future agents, and
  // cross-domain insights cannot collide inside one upsert batch.
  const dedupe_key = [
    a.insight_type,
    sourceDomain,
    relationshipScope,
    agentKey ?? "",
    a.analytics_key,
    a.related_key ?? "",
    a.window_start,
    a.window_end,
  ].join("|");
  return {
    organisation_id: a.org,
    user_id: a.user,
    insight_type: a.insight_type,
    title: a.title,
    body: a.body,
    summary: a.title,
    severity: a.severity,
    window_start: a.window_start,
    window_end: a.window_end,
    source_result_ids: a.source_result_ids,
    source_observation_ids: a.source_observation_ids,
    evidence_json: a.evidence,
    generated_by: "deterministic",
    model_metadata: {},
    metadata: {
      analytics_key: a.analytics_key,
      related_key: a.related_key ?? null,
      agent_key: agentKey,
    },
    prompt_version_id: null,
    dedupe_key,
    status: "active",
    source_domain: sourceDomain,
    related_source_domain: a.related_source_domain ?? null,
    relationship_scope: relationshipScope,
    agent_key: agentKey,
  };
}

export async function generateDeterministicInsights(
  admin: SupabaseClient,
  input: { userId: string; organisationId: string; window?: WindowType },
): Promise<{ written: number }> {
  const window = input.window ?? DEFAULT_WINDOW;
  const days = WINDOW_DAYS[window];
  const today = isoDate(new Date());
  const startD = new Date();
  startD.setUTCDate(startD.getUTCDate() - days + 1);
  const window_start = isoDate(startD);

  const { data: results, error } = await admin
    .from("analytics_results")
    .select("*")
    .eq("user_id", input.userId)
    .eq("organisation_id", input.organisationId)
    .eq("window_end", today);
  if (error) throw new Error(`insights: load results failed: ${error.message}`);
  if (!results?.length) return { written: 0 };

  const rows: any[] = [];
  for (const r of results as any[]) {
    const attribution = {
      source_domain: r.source_domain ?? "progress",
      related_source_domain: r.related_source_domain ?? null,
      relationship_scope: r.relationship_scope ?? "within_domain",
      agent_key: r.agent_key ?? null,
    };
    const isSupport = attribution.source_domain === "support";
    const agentPrefix = isSupport && attribution.agent_key ? `${attribution.agent_key}: ` : "";

    if (r.result_type === "classification" && r.classification_label) {
      rows.push(
        insightRow({
          org: input.organisationId,
          user: input.userId,
          insight_type: "focused",
          analytics_key: r.analytics_key,
          window_start,
          window_end: today,
          title: `${agentPrefix}Current ${r.analytics_key.replaceAll(".", " ")}: ${r.classification_label}`,
          body: `Your latest answer placed ${r.analytics_key.replaceAll(".", " ")} at "${r.classification_label}".`,
          severity: classifSeverity(r.classification_rank),
          source_result_ids: [r.id],
          source_observation_ids: r.source_observation_ids ?? [],
          evidence: { classification_key: r.classification_key, rank: r.classification_rank },
          ...attribution,
        }),
      );
    }
    if (r.result_type === "trend" && r.direction) {
      const vj = (r.value_json ?? {}) as { mean?: number; slope?: number; n?: number };
      const n = typeof vj.n === "number" ? vj.n : (r.sample_count ?? 0);
      const slope = typeof vj.slope === "number" ? Math.abs(vj.slope) : 0;
      // Skip only truly empty rows; every other trend gets a one-line explanation
      // so the section popovers always have something to render.
      if (n < 2) continue;
      const isFlat = r.direction === "flat" || slope < 0.05;
      const sampleCount = vj.n ?? r.sample_count ?? n;
      const meanRaw = typeof vj.mean === "number" ? vj.mean : null;
      const label = humanLabel(r.analytics_key);
      const { title, body } = renderTrendCopy({
        agentPrefix,
        label,
        analyticsKey: r.analytics_key,
        signalType: r.signal_type ?? null,
        direction: r.direction as string,
        isFlat,
        n: sampleCount,
        mean: meanRaw,
      });
      rows.push(
        insightRow({
          org: input.organisationId,
          user: input.userId,
          insight_type: "weekly",
          analytics_key: r.analytics_key,
          window_start,
          window_end: today,
          title,
          body,
          severity: "neutral",
          source_result_ids: [r.id],
          source_observation_ids: r.source_observation_ids ?? [],
          evidence: { mean: vj.mean, slope: vj.slope, n: vj.n },
          ...attribution,
        }),
      );
    }
    if (r.result_type === "relationship" && typeof r.strength === "number" && r.strength >= 0.3) {
      const vj = (r.value_json ?? {}) as { r?: number; pairs?: number };
      const isCross = attribution.relationship_scope === "cross_domain";
      const titlePrefix =
        isCross && attribution.agent_key ? `${attribution.agent_key} check-ins: ` : agentPrefix;
      rows.push(
        insightRow({
          org: input.organisationId,
          user: input.userId,
          insight_type: "weekly",
          analytics_key: r.analytics_key,
          related_key: r.related_analytics_key,
          window_start,
          window_end: today,
          title: `${titlePrefix}${r.analytics_key.replaceAll(".", " ")} appeared alongside ${(r.related_analytics_key ?? "").replaceAll(".", " ")}`,
          body: `These two were associated with each other across ${vj.pairs ?? r.sample_count} shared days (correlation ${(vj.r ?? 0).toFixed(2)}). This is an association, not a cause.`,
          severity: "neutral",
          source_result_ids: [r.id],
          source_observation_ids: r.source_observation_ids ?? [],
          evidence: { r: vj.r, pairs: vj.pairs, method: "pearson", note: "association only" },
          ...attribution,
        }),
      );
    }
  }

  if (!rows.length) return { written: 0 };

  // Collapse duplicate dedupe_keys before upsert. Postgres ON CONFLICT DO UPDATE
  // cannot affect the same conflict target twice in one statement, so two rows
  // sharing a dedupe_key in the same batch would fail the entire upsert.
  const byKey = new Map<string, any>();
  for (const r of rows) {
    if (byKey.has(r.dedupe_key)) {
      console.warn("[analytics-insights] duplicate dedupe_key in batch, last write wins", {
        dedupe_key: r.dedupe_key,
      });
    }
    byKey.set(r.dedupe_key, r);
  }
  const deduped = Array.from(byKey.values());

  // Supersede prior active deterministic rows for the same (insight_type,
  // analytics_key, related_key, source_domain, agent_key) so each daily
  // refresh REPLACES yesterday's row instead of stacking a new active row.
  // Without this, dedupe_key (which includes window_start) shifts every
  // day → unbounded accumulation of stale duplicates in the UI.
  const supersedeKeys = deduped.map((r) => ({
    insight_type: r.insight_type,
    analytics_key: r.metadata?.analytics_key ?? null,
    related_key: r.metadata?.related_key ?? null,
    source_domain: r.source_domain,
    agent_key: r.agent_key,
  }));
  // Run sequentially: each call scopes by metadata.analytics_key which can't
  // be expressed as a single bulk IN(). Volume is small (<= deduped.length).
  for (const k of supersedeKeys) {
    let q = admin
      .from("analytics_insights")
      .update({ status: "superseded", updated_at: new Date().toISOString() })
      .eq("organisation_id", deduped[0].organisation_id)
      .eq("user_id", deduped[0].user_id)
      .eq("insight_type", k.insight_type)
      .eq("status", "active")
      .eq("generated_by", "deterministic")
      .eq("source_domain", k.source_domain)
      .filter("metadata->>analytics_key", "eq", k.analytics_key ?? "");
    if (k.agent_key) q = q.eq("agent_key", k.agent_key);
    else q = q.is("agent_key", null);
    if (k.related_key) q = q.filter("metadata->>related_key", "eq", k.related_key);
    const { error: supErr } = await q;
    if (supErr) console.warn("[analytics-insights] supersede failed:", supErr.message);
  }

  const { error: upErr } = await admin
    .from("analytics_insights")
    .upsert(deduped, { onConflict: "organisation_id,user_id,dedupe_key" });
  if (upErr) throw new Error(`insights: upsert failed: ${upErr.message}`);
  return { written: deduped.length };
}
