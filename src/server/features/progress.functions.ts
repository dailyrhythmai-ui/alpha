import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { loadQuestionPlanBySurface } from "@/server/features/question-plan";
import { SURFACE_KEYS } from "@/server/features/surfaces";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  isFreeText,
  formatTaggedChunk,
  mergeFreeText,
  coerceToText,
} from "@/server/features/progress.append";
import type { JsonValue } from "@/features/onboarding/types";
import { todayIsoInZone, isValidIanaTimezone, shiftIsoDate } from "@/lib/local-date";
import { throwSupabaseError } from "@/server/features/errors";
import { kickAnalyticsRefresh } from "@/server/lib/kickAnalyticsRefresh";

const PROGRESS_SURFACE = SURFACE_KEYS.PROGRESS;

/* ------------------------------- get plan -------------------------------- */

export const getProgressPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const plan = await loadQuestionPlanBySurface(PROGRESS_SURFACE);
    if (!plan) return { enabled: false as const };
    return {
      enabled: true as const,
      question_set: plan.question_set,
      questions: plan.questions,
    };
  });

/* --------------------------- get latest logs ----------------------------- */

const getLogsSchema = z.object({
  days: z.number().int().min(1).max(365).optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

const getLogsForDateSchema = z.object({
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const getProgressLogsForDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => getLogsForDateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("progress_logs")
      .select(
        "id, log_date, question_key, question_set_key, question_prompt_snapshot, response_type, answer, source, section, field, metadata, created_at, updated_at",
      )
      .eq("user_id", context.userId)
      .eq("log_date", data.log_date);
    if (error) throwSupabaseError(error, "error");

    // Read the canonical Pct breakdown the pipeline cached for this day so
    // the Progress page can pre-fill the hydration/nutrition/activity
    // good/okay/bad chips when the user has logged quantities but hasn't
    // explicitly rated the pillar. Mirrors `toneFromPct` in
    // supabase/functions/_shared/analytics/wellbeing-derive.ts (85/55).
    const { data: metricsRow } = await context.supabase
      .from("agent_daily_metrics")
      .select("metrics")
      .eq("user_id", context.userId)
      .eq("agent_key", "wellbeing_agent")
      .eq("log_date", data.log_date)
      .maybeSingle();

    const breakdown =
      ((metricsRow?.metrics as Record<string, unknown> | undefined)?.breakdown as
        | Record<string, number | null | undefined>
        | undefined) ?? null;

    function toneFromPct(pct: unknown): "good" | "okay" | "bad" | null {
      if (typeof pct !== "number" || !Number.isFinite(pct)) return null;
      if (pct >= 85) return "good";
      if (pct >= 55) return "okay";
      return "bad";
    }

    // Only emit a derived tone for a pillar when the user has logged at
    // least one input for that pillar today. Otherwise hydration/activity
    // (which always resolve to 0 with no logs) would show "Bad" before
    // the user has done anything, while nutrition (calories null) shows
    // nothing — inconsistent. Mirror nutrition's behaviour across all
    // three pillars by gating on log presence.
    const HYDRATION_KEYS = new Set([
      "prg_water_glasses",
      "prg_water_text",
      "prg_hydration_status",
    ]);
    const NUTRITION_KEYS = new Set([
      "prg_meal_kcal",
      "prg_meal_text",
      "prg_nutrition_status",
    ]);
    const ACTIVITY_KEYS = new Set([
      "prg_activity_kcal",
      "prg_activity_text",
      "prg_activity_status",
    ]);
    let hasHydration = false;
    let hasNutrition = false;
    let hasActivity = false;
    for (const row of rows ?? []) {
      const k = (row as { question_key: string }).question_key;
      if (HYDRATION_KEYS.has(k)) hasHydration = true;
      if (NUTRITION_KEYS.has(k)) hasNutrition = true;
      if (ACTIVITY_KEYS.has(k)) hasActivity = true;
    }

    const derivedStatus: {
      hydration: "good" | "okay" | "bad" | null;
      nutrition: "good" | "okay" | "bad" | null;
      activity: "good" | "okay" | "bad" | null;
    } = {
      hydration: hasHydration ? toneFromPct(breakdown?.hydration) : null,
      nutrition: hasNutrition ? toneFromPct(breakdown?.calories) : null,
      activity: hasActivity ? toneFromPct(breakdown?.activity) : null,
    };

    return { logs: rows ?? [], derivedStatus };
  });

export const getLatestProgressLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => getLogsSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const limit = data.limit ?? 100;
    let query = context.supabase
      .from("progress_logs")
      .select(
        "id, log_date, question_key, question_set_key, question_prompt_snapshot, response_type, answer, source, section, field, metadata, created_at, updated_at",
      )
      .eq("user_id", context.userId)
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);

    if (data.days) {
      const zone = await resolveZoneFor(context.userId);
      const today = todayIsoInZone(zone);
      const since = shiftIsoDate(today, -data.days);
      query = query.gte("log_date", since);
    }

    const { data: rows, error } = await query;
    if (error) throwSupabaseError(error, "error");
    return { logs: rows ?? [] };
  });

/* ----------------------------- write entries ----------------------------- */

const entrySchema = z.object({
  question_key: z.string().min(1),
  value: z.unknown(),
});

const submitSchema = z.object({
  log_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  source: z.enum(["manual", "voice"]).default("manual"),
  entries: z.array(entrySchema).min(1).max(200),
  tz: z.string().trim().min(1).max(80).optional(),
});

function toJson(value: unknown): JsonValue {
  if (value === undefined) return null;
  return value as JsonValue;
}

async function resolveZoneFor(userId: string, hint?: string | null): Promise<string> {
  const { data } = await supabaseAdmin
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", userId)
    .maybeSingle();
  const profileTz = data?.timezone as string | null | undefined;
  if (profileTz && isValidIanaTimezone(profileTz)) return profileTz;
  if (hint && isValidIanaTimezone(hint)) return hint;
  return "UTC";
}

export const submitProgressEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => submitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const plan = await loadQuestionPlanBySurface(PROGRESS_SURFACE);
    if (!plan) {
      throw new Error(`Progress feature is not enabled for this organisation.`);
    }
    const organisationId = await getCurrentOrganisationId();
    const byKey = new Map(plan.questions.map((q) => [q.key, q]));
    const zone = await resolveZoneFor(context.userId, data.tz);
    const log_date = data.log_date ?? todayIsoInZone(zone);

    // Free-text answers: manual page edits OVERWRITE the stored value (the
    // user can see and edit the full text in the popup, so Save = source of
    // truth). Voice/Aria writes still APPEND with a [aria HH:MM] tag so a
    // running transcript-style log isn't clobbered.
    const isAppendingVoice = data.source === "voice";
    const freeTextKeys = data.entries
      .map((e) => byKey.get(e.question_key))
      .filter((q): q is NonNullable<typeof q> => !!q && isFreeText(q.response_type))
      .map((q) => q.key);

    const existingByKey = new Map<string, unknown>();
    if (isAppendingVoice && freeTextKeys.length) {
      const { data: existing } = await supabaseAdmin
        .from("progress_logs")
        .select("question_key, answer")
        .eq("user_id", context.userId)
        .eq("log_date", log_date)
        .in("question_key", freeTextKeys);
      for (const row of existing ?? []) {
        existingByKey.set(row.question_key, row.answer);
      }
    }

    // For prg_mood_status manual writes we preserve the running check-in
    // history (metadata.entries from MoodNowCard) and flip metadata.overridden
    // so subsequent check-ins stop changing the answer until the user clears it.
    const MOOD_KEY = "prg_mood_status";
    const isManualMood = !isAppendingVoice && data.entries.some((e) => e.question_key === MOOD_KEY);
    let moodPrevMeta: Record<string, unknown> = {};
    if (isManualMood) {
      const { data: row } = await supabaseAdmin
        .from("progress_logs")
        .select("metadata")
        .eq("user_id", context.userId)
        .eq("log_date", log_date)
        .eq("question_key", MOOD_KEY)
        .maybeSingle();
      moodPrevMeta = (row?.metadata as Record<string, unknown> | undefined) ?? {};
    }

    const now = new Date();
    const deleteKeys: string[] = [];
    const rows = data.entries.flatMap((entry) => {
      const q = byKey.get(entry.question_key);
      if (!q) return [];

      let answer: JsonValue;
      if (isFreeText(q.response_type)) {
        const incoming = coerceToText(entry.value);
        if (isAppendingVoice) {
          if (!incoming.trim()) return []; // skip empty voice append
          const chunk = formatTaggedChunk(data.source, incoming, now);
          answer = mergeFreeText(existingByKey.get(q.key), chunk) as JsonValue;
        } else {
          // Manual edit → overwrite. If the user cleared the field
          // (empty/whitespace), delete the row instead of writing "" — an
          // empty answer is not a real entry and would otherwise show up
          // as a "partial" dot in analytics.
          if (!incoming.trim()) {
            deleteKeys.push(q.key);
            return [];
          }
          answer = incoming as JsonValue;
        }
      } else {
        const v = toJson(entry.value);
        // Clearing a structured answer (toggle off) → delete the row instead
        // of writing NULL (the `answer` column is NOT NULL).
        if (v === null) {
          deleteKeys.push(q.key);
          return [];
        }
        answer = v;
      }

      return [
        {
          user_id: context.userId,
          organisation_id: organisationId,
          question_set_id: plan.question_set.id,
          question_set_key: plan.question_set.key,
          question_set_version: plan.question_set.version,
          question_definition_id: q.id,
          question_key: q.key,
          question_version: 1,
          question_prompt_snapshot: q.prompt,
          log_date,
          surface_key: PROGRESS_SURFACE,
          section: typeof q.metadata.section === "string" ? q.metadata.section : null,
          field: q.output_mapping.field ?? null,
          response_type: q.response_type,
          answer,
          source: data.source === "manual" ? "manual" : "agent",
          metadata: {
            ...(isManualMood && q.key === MOOD_KEY
              ? { ...moodPrevMeta, overridden: true, source: "progress_manual" }
              : {}),
            ...(data.source === "voice" ? { channel: "voice" } : {}),
          },
        },
      ];
    });

    if (deleteKeys.length) {
      const { error: delError } = await context.supabase
        .from("progress_logs")
        .delete()
        .eq("user_id", context.userId)
        .eq("log_date", log_date)
        .in("question_key", deleteKeys);
      if (delError) throwSupabaseError(delError, "error");
    }

    if (!rows.length) {
      // Deletes cascade analytics_observations via FK, but analytics_results
      // are not re-aggregated automatically. Kick the pipeline so trends /
      // on-time % / target cards refresh after the user clears a value.
      if (deleteKeys.length) {
        kickAnalyticsRefresh(context.userId, organisationId);
      }
      return { success: true, written: 0, skipped: data.entries.length };
    }

    const { error } = await context.supabase
      .from("progress_logs")
      .upsert(rows, { onConflict: "user_id,question_key,log_date" });
    if (error) throwSupabaseError(error, "error");

    // Fire-and-forget the canonical analytics pipeline on the edge
    // function. Normalize, recompute, deterministic + LLM insights all
    // run there as one pass. The /analytics bundle context refetches on
    // the `aria:data-changed` event after a short delay so the UI picks
    // up the new observations and results without a duplicate Node
    // normalize step here.
    kickAnalyticsRefresh(context.userId, organisationId);

    return {
      success: true,
      written: rows.length,
      skipped: data.entries.length - rows.length,
    };
  });
