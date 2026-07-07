// Source-domain → analytics_observations normalizers.
//
// CANONICAL CONTRACT (updated 2026-05-23):
//   `progress_logs` is the ONLY analytics source. Every per-day fact about
//   the user — typed input, agent-captured input, agent-derived tone —
//   lives there with `source ∈ {manual, agent, derived}` and an
//   `analytics_mappings` row keyed by (question_set_key, question_key, field).
//
//   legacy transcript storage has been removed; structured agent answers live in progress_logs transcript memory only. It is never
//   read by analytics. Agent writer tools (`write_agent_questions`,
//   `write_progress_logs`, `write_<agent>_log`) all funnel canonical
//   facts written directly to progress_logs via `write_progress_logs`.
//
// To add a new domain (medication_doses, sleep_sessions, …):
//   1. Add the questions to question_definitions + question_set_items.
//   2. Add analytics_mappings rows so the progress normalizer below picks
//      them up.
//   3. (Optional) Add an entry to the derives registry if the agent
//      computes a numeric metric → derived tone row in progress_logs.
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import type { MappingRow, NormalizerLoaderArgs, SourceNormalizer } from "./types.ts";
import { applyScoring } from "./scoring.ts";
import { dayPartFromSection, mappingKey } from "./math.ts";
import { resolveTimeDeviationTargets, withInjectedTarget } from "./scoring-targets.ts";

/* ── progress ────────────────────────────────────────────────────────────── */

export async function loadRecentProgressIds(
  admin: SupabaseClient,
  a: NormalizerLoaderArgs,
): Promise<string[]> {
  const { data, error } = await admin
    .from("progress_logs")
    .select("id")
    .eq("user_id", a.userId)
    .eq("organisation_id", a.organisationId)
    .gte("log_date", a.sinceIso);
  if (error) throw new Error(`load_recent_progress_logs: ${error.message}`);
  return (data ?? []).map((r: any) => r.id);
}

export async function normalizeProgressLogs(
  admin: SupabaseClient,
  logIds: string[],
): Promise<number> {
  if (!logIds.length) return 0;
  const { data: logs, error: logErr } = await admin
    .from("progress_logs")
    .select(
      "id, user_id, organisation_id, question_set_key, question_key, field, response_type, answer, log_date, section, metadata",
    )
    .in("id", logIds);
  if (logErr) throw new Error(`normalize: load logs failed: ${logErr.message}`);
  if (!logs?.length) return 0;

  const orgIds = Array.from(new Set(logs.map((l: any) => l.organisation_id)));
  const { data: mappings, error: mapErr } = await admin
    .from("analytics_mappings")
    .select(
      "id, organisation_id, question_set_key, question_key, field, analytics_key, analytics_label, canonical_key, signal_type, value_type, value_direction, scoring_method, scoring_config, include_in_trends, include_in_relationships, include_in_insights, status, source_domain, agent_key",
    )
    .in("organisation_id", orgIds)
    .or("source_table.is.null,source_table.eq.progress_logs")
    .eq("status", "active");
  if (mapErr) throw new Error(`normalize: load mappings failed: ${mapErr.message}`);
  if (!mappings?.length) return 0;

  // One progress_log row can produce multiple observations — e.g. the
  // reflection summary log feeds both a tone classification (LLM) and
  // a `passthrough_text` snippet. Index as a list per (qsk, qk, field).
  const idx = new Map<string, MappingRow[]>();
  for (const m of mappings as any[]) {
    const key = mappingKey(m.organisation_id, m.question_set_key, m.question_key, m.field);
    const list = idx.get(key) ?? [];
    list.push(m);
    idx.set(key, list);
  }

  // Bulk-load `time_deviation` targets from user_preferences once. See
  // `scoring-targets.ts` for the full rationale.
  const userIds = Array.from(new Set(logs.map((l: any) => l.user_id)));
  const targetByUserAndKey = await resolveTimeDeviationTargets(admin, { userIds });

  const rows: any[] = [];
  for (const log of logs as any[]) {
    const mappingList = idx.get(
      mappingKey(log.organisation_id, log.question_set_key, log.question_key, log.field),
    );
    if (!mappingList?.length) continue;
    for (const m of mappingList) {
      const scoringMapping = withInjectedTarget(m, log.user_id, targetByUserAndKey);
      let r;
      try {
        r = applyScoring(scoringMapping, log.answer, { metadata: log.metadata ?? null });
      } catch (err) {
        console.warn(
          `[normalize] applyScoring threw for log ${log.id} (${log.question_key} → ${m.canonical_key}):`,
          err instanceof Error ? err.message : String(err),
        );
        continue;
      }
      if (r.skip) continue;
    // Preserve per-event detail (intra-day timestamps + amounts/tags) into
    // evidence_json so the analytics page and agents can describe the day
    // at the granularity the user logged it — without adding a parallel
    // read path off progress_logs. Source of truth = analytics pipeline.
    const metaEntries = log.metadata && Array.isArray((log.metadata as any).entries)
      ? ((log.metadata as any).entries as Array<Record<string, unknown>>)
      : null;
    const evidence: Record<string, unknown> = { ...(r.evidence ?? {}) };
    if (metaEntries && metaEntries.length > 0) {
      evidence.entries = metaEntries;
    }
    rows.push({
      organisation_id: log.organisation_id,
      user_id: log.user_id,
      progress_log_id: log.id,
      analytics_mapping_id: m.id,
      question_set_key: log.question_set_key,
      question_key: log.question_key,
      field: log.field,
      analytics_key: m.analytics_key,
      analytics_label: m.analytics_label,
      canonical_key: m.canonical_key,
      signal_type: m.signal_type,
      value_type: m.value_type,
      log_date: log.log_date,
      day_part: dayPartFromSection(log.section),
      raw_value: log.answer ?? null,
      numeric_value: r.numeric_value ?? null,
      normalized_value: r.normalized_value ?? null,
      boolean_value: r.boolean_value ?? null,
      category_value: r.category_value ?? null,
      tag_values: r.tag_values ?? null,
      text_value: r.text_value ?? null,
      time_value: r.time_value ?? null,
      date_value: r.date_value ?? null,
      duration_seconds: r.duration_seconds ?? null,
      classification_key: r.classification_key ?? null,
      classification_label: r.classification_label ?? null,
      classification_rank: r.classification_rank ?? null,
      evidence_json: evidence,
      status: "active",
      // Full attribution. source_domain + agent_key come off the mapping so
      // each agent gets its own analytics lane (e.g. wind_down → meditation).
      // source_table stays progress_logs because that's where the row came from.
      source_domain: (m as any).source_domain ?? "progress",
      source_table: "progress_logs",
      source_record_id: log.id,
      agent_key: (m as any).agent_key ?? null,
    });
    }
  }

  if (!rows.length) return 0;
  const { error: upErr } = await admin
    .from("analytics_observations")
    .upsert(rows, { onConflict: "organisation_id,user_id,progress_log_id,analytics_mapping_id" });
  if (upErr) throw new Error(`normalize: upsert failed: ${upErr.message}`);
  return rows.length;
}

/* ── registry ────────────────────────────────────────────────────────────── */

// Only one source: progress_logs. Legacy agent_transcripts table was removed; no other source feeds
// analytics. If/when a brand-new source table appears (e.g. medication_doses
// or sleep_sessions written by a wearable webhook), add another entry here.
export const SOURCE_NORMALIZERS: SourceNormalizer[] = [
  {
    domain: "progress",
    sourceTable: "progress_logs",
    loadRecentIds: loadRecentProgressIds,
    normalize: normalizeProgressLogs,
  },
];
