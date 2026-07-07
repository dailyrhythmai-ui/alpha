// Generic orchestrator for AgentDeriveEntry. For each registered entry:
//
//   1. Find candidate (user, log_date) days from the declared progress/agent
//      log inputs.
//   2. Pre-load the relevant rows once per day.
//   3. Call entry.compute() per day.
//   4. Upsert agent_daily_metrics with the numeric `metrics` (read-side
//      cache for Home, etc.).
//   5. Upsert progress_logs with source='derived' for each tone_log, UNLESS
//      an explicit (user / agent) progress_logs row already exists for that
//      day+key. Derived rows can be overwritten by later derives, but never
//      clobber explicit user/agent input.
//
// Derived progress_logs rows are picked up by the standard progress
// normalizer (matched by analytics_mappings on question_key), so the rest
// of the analytics pipeline doesn't need to know about derivations.

// deno-lint-ignore-file no-explicit-any
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { AGENT_DERIVES } from "./registry.ts";
import type { AgentDeriveEntry, AgentDeriveResult } from "./types.ts";

export interface RunArgs {
  userId: string;
  organisationId: string;
  sinceIso: string;
}

export async function runAgentDerives(
  admin: SupabaseClient,
  args: RunArgs,
): Promise<AgentDeriveResult[]> {
  const results: AgentDeriveResult[] = [];
  for (const entry of AGENT_DERIVES) {
    try {
      results.push(await runOne(admin, entry, args));
    } catch (e) {
      results.push({
        agent_key: entry.agent_key,
        days_processed: 0,
        derived_logs_written: 0,
        skipped_explicit: 0,
        agent_daily_metrics_upserts: 0,
        errors: [String((e as Error)?.message ?? e)],
      });
    }
  }
  return results;
}

async function runOne(
  admin: SupabaseClient,
  entry: AgentDeriveEntry,
  args: RunArgs,
): Promise<AgentDeriveResult> {
  const result: AgentDeriveResult = {
    agent_key: entry.agent_key,
    days_processed: 0,
    derived_logs_written: 0,
    skipped_explicit: 0,
    agent_daily_metrics_upserts: 0,
    errors: [],
  };

  const wantedProgressKeys = entry.inputs.progress_log_keys ?? [];
  if (!wantedProgressKeys.length) return result;

  // 1) Candidate days = days with at least one matching input row.
  const candidateDays = new Set<string>();

  if (wantedProgressKeys.length) {
    const { data, error } = await admin
      .from("progress_logs")
      .select("log_date")
      .eq("user_id", args.userId)
      .eq("organisation_id", args.organisationId)
      .gte("log_date", args.sinceIso)
      .in("question_key", wantedProgressKeys);
    if (error) {
      result.errors.push(`candidate_days_progress: ${error.message}`);
      return result;
    }
    for (const r of data ?? []) candidateDays.add((r as any).log_date);
  }

  if (candidateDays.size === 0) return result;
  const logDates = Array.from(candidateDays);

  // 2) Pre-load inputs in bulk.
  let progressRows: any[] = [];
  if (wantedProgressKeys.length) {
    const { data, error } = await admin
      .from("progress_logs")
      .select("log_date, question_key, answer, metadata, source")
      .eq("user_id", args.userId)
      .eq("organisation_id", args.organisationId)
      .in("log_date", logDates)
      .in("question_key", wantedProgressKeys);
    if (error) {
      result.errors.push(`load_progress: ${error.message}`);
      return result;
    }
    progressRows = data ?? [];
  }

  let profile: any = null;
  if (entry.inputs.needs_profile) {
    const { data } = await admin
      .from("user_profiles")
      .select("height_cm, weight_kg, date_of_birth, gender")
      .eq("user_id", args.userId)
      .maybeSingle();
    const { data: actPref } = await admin
      .from("user_preferences")
      .select("answer")
      .eq("user_id", args.userId)
      .eq("question_key", "onb_activity_level")
      .maybeSingle();
    const raw = (actPref as any)?.answer as unknown;
    const v =
      typeof raw === "string"
        ? raw
        : raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)
          ? String((raw as Record<string, unknown>).value)
          : null;
    const activity_level =
      v === "sedentary" || v === "light" || v === "moderate" || v === "active" ? v : null;
    const { data: nutPref } = await admin
      .from("user_preferences")
      .select("answer")
      .eq("user_id", args.userId)
      .eq("question_key", "onb_nutrition_goal")
      .maybeSingle();
    const rawN = (nutPref as any)?.answer as unknown;
    const vN =
      typeof rawN === "string"
        ? rawN
        : rawN && typeof rawN === "object" && "value" in (rawN as Record<string, unknown>)
          ? String((rawN as Record<string, unknown>).value)
          : null;
    const nutrition_goal =
      vN === "lose" || vN === "maintain" || vN === "gain" ? vN : null;
    profile = data ? { ...data, activity_level, nutrition_goal } : null;
  }

  // 3) Resolve the question_set + question_definitions used to write derived
  //    rows. Loaded once per entry.
  const { data: qs } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("organisation_id", args.organisationId)
    .eq("key", entry.question_set_key)
    .eq("status", "active")
    .maybeSingle();

  // No derived question_set seeded → nothing to write, but metrics can still
  // be upserted (compute path doesn't depend on having tone rows). qDefs are
  // looked up by tone_log.question_key produced inside compute(), so we have
  // to load the org's active definitions; the set is small (<200 rows) and
  // pulled once per derive entry, not per day.
  const { data: qDefs } = await admin
    .from("question_definitions")
    .select("id, key, version, prompt, response_type")
    .eq("organisation_id", args.organisationId)
    .eq("status", "active");
  const qDefByKey = new Map<string, any>();
  for (const q of qDefs ?? []) qDefByKey.set((q as any).key, q);

  // 4) Per day: compute + persist.
  for (const log_date of logDates) {
    const progressLogsByKey = new Map<string, any[]>();
    for (const r of progressRows) {
      if (r.log_date !== log_date) continue;
      const arr = progressLogsByKey.get(r.question_key) ?? [];
      arr.push(r);
      progressLogsByKey.set(r.question_key, arr);
    }

    let out;
    try {
      out = await entry.compute({
        admin,
        userId: args.userId,
        organisationId: args.organisationId,
        logDate: log_date,
        progressLogsByKey,
        profile,
      });
    } catch (e) {
      result.errors.push(`compute ${log_date}: ${String((e as Error)?.message ?? e)}`);
      continue;
    }
    if (!out) continue;
    result.days_processed += 1;

    // 4a) Upsert numeric cache.
    const { error: upMetricsErr } = await admin.from("agent_daily_metrics").upsert(
      {
        organisation_id: args.organisationId,
        user_id: args.userId,
        agent_key: entry.agent_key,
        log_date,
        metrics: out.metrics,
        formula_version: out.formula_version,
        computed_at: new Date().toISOString(),
      } as never,
      { onConflict: "organisation_id,user_id,agent_key,log_date" },
    );
    if (upMetricsErr) {
      result.errors.push(`upsert_metrics ${log_date}: ${upMetricsErr.message}`);
    } else {
      result.agent_daily_metrics_upserts += 1;
    }

    // 4b) Write tone logs to progress_logs (source='derived'), skipping any
    //     key where an explicit user/agent row exists for the same day.
    if (!out.tone_logs.length || !qs) continue;

    // Look at existing progress_logs for this day at any of the explicit or
    // derived keys we plan to touch, so we can honour explicit input.
    const touchedKeys = new Set<string>();
    for (const t of out.tone_logs) {
      touchedKeys.add(t.question_key);
      for (const k of t.explicit_question_keys) touchedKeys.add(k);
    }
    const { data: existing } = await admin
      .from("progress_logs")
      .select("question_key, source")
      .eq("user_id", args.userId)
      .eq("organisation_id", args.organisationId)
      .eq("log_date", log_date)
      .in("question_key", Array.from(touchedKeys));
    const explicitByKey = new Map<string, string>();
    for (const r of existing ?? []) {
      if ((r as any).source && (r as any).source !== "derived") {
        explicitByKey.set((r as any).question_key, (r as any).source);
      }
    }

    const toUpsert: any[] = [];
    for (const t of out.tone_logs) {
      const beatenBy = t.explicit_question_keys.find((k) => explicitByKey.has(k));
      if (beatenBy) {
        result.skipped_explicit += 1;
        continue;
      }
      const qDef = qDefByKey.get(t.question_key);
      if (!qDef) {
        result.errors.push(`missing_question_definition: ${t.question_key}`);
        continue;
      }
      toUpsert.push({
        organisation_id: args.organisationId,
        user_id: args.userId,
        question_set_id: qs.id,
        question_set_key: qs.key,
        question_set_version: qs.version,
        question_definition_id: qDef.id,
        question_key: qDef.key,
        question_version: qDef.version,
        question_prompt_snapshot: qDef.prompt,
        response_type: qDef.response_type,
        log_date,
        surface_key: "analytics_pipeline",
        section: null,
        field: null,
        answer: t.tone,
        source: "derived",
        metadata: {
          derived: true,
          pillar: t.pillar,
          pct: t.pct,
          canonical_key: t.canonical_key,
          formula_version: out.formula_version,
          agent_key: entry.agent_key,
        },
      });
    }

    if (!toUpsert.length) continue;

    // Upsert by the natural progress_logs key. Only overwrite when the
    // existing row is itself derived; otherwise the unique constraint
    // collides and we skip (explicit wins).
    for (const row of toUpsert) {
      const prevSource = explicitByKey.get(row.question_key);
      if (prevSource) continue; // belt-and-braces; should already be filtered
      const { error: upErr } = await admin
        .from("progress_logs")
        .upsert(row, { onConflict: "user_id,question_key,log_date" });
      if (upErr) {
        result.errors.push(`upsert_log ${log_date}/${row.question_key}: ${upErr.message}`);
      } else {
        result.derived_logs_written += 1;
      }
    }
  }

  return result;
}