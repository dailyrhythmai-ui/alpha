/**
 * Habit setup state. Source of truth = `user_preferences`:
 *   - `onb_habit_text`        : the user's locked habit (string)
 *   - `onb_habit_locked_at`   : ISO timestamp when it was locked
 *   - `onb_habit_enabled`     : boolean (true while a habit exists)
 *
 * No new tool surface: Hugo reads/writes the same keys through the existing
 * `read_user_preferences` / `write_user_preferences` tools.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { throwSupabaseError } from "@/server/features/errors";
import type { JsonValue } from "@/features/onboarding/types";
import { kickAnalyticsRefresh } from "@/server/lib/kickAnalyticsRefresh";

const HABIT_TEXT_KEY = "onb_habit_text";
const HABIT_LOCKED_AT_KEY = "onb_habit_locked_at";
const HABIT_ENABLED_KEY = "onb_habit_enabled";

function prefRow(args: {
  user_id: string;
  organisation_id: string;
  question_key: string;
  question_text: string;
  answer: JsonValue;
  response_type: string;
  output_field: string;
}) {
  return {
    user_id: args.user_id,
    organisation_id: args.organisation_id,
    question_key: args.question_key,
    question_order: 0,
    section: "Habit",
    question_text: args.question_text,
    answer: args.answer,
    source: "manual",
    response_type: args.response_type,
    output_field: args.output_field,
    output_target: "user_preferences",
    category: "habit",
    routine_key: null,
  };
}

export const getHabit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_preferences")
      .select("question_key, answer")
      .eq("user_id", context.userId)
      .in("question_key", [HABIT_TEXT_KEY, HABIT_LOCKED_AT_KEY, HABIT_ENABLED_KEY]);
    if (error) throwSupabaseError(error, "error");
    const byKey = new Map<string, unknown>();
    for (const row of data ?? []) byKey.set(row.question_key, row.answer);
    const rawText = byKey.get(HABIT_TEXT_KEY);
    const text =
      typeof rawText === "string"
        ? rawText
        : rawText && typeof rawText === "object" && "value" in (rawText as Record<string, unknown>)
          ? String((rawText as Record<string, unknown>).value ?? "")
          : "";
    const rawLocked = byKey.get(HABIT_LOCKED_AT_KEY);
    const lockedAt =
      typeof rawLocked === "string"
        ? rawLocked
        : rawLocked && typeof rawLocked === "object" && "value" in (rawLocked as Record<string, unknown>)
          ? String((rawLocked as Record<string, unknown>).value ?? "")
          : null;
    return {
      text: text || null,
      locked_at: lockedAt || null,
      enabled: !!text,
    };
  });

const setHabitSchema = z.object({
  text: z.string().trim().min(1).max(200),
});

export const setHabit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => setHabitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const nowIso = new Date().toISOString();
    const rows = [
      prefRow({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: HABIT_TEXT_KEY,
        question_text: "Your locked daily habit",
        answer: data.text as unknown as JsonValue,
        response_type: "text",
        output_field: "habit_text",
      }),
      prefRow({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: HABIT_LOCKED_AT_KEY,
        question_text: "When the habit was locked",
        answer: nowIso as unknown as JsonValue,
        response_type: "timestamp",
        output_field: "habit_locked_at",
      }),
      prefRow({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: HABIT_ENABLED_KEY,
        question_text: "Is the habit agent active?",
        answer: true as unknown as JsonValue,
        response_type: "boolean",
        output_field: "habit_enabled",
      }),
    ];
    const { error } = await context.supabase
      .from("user_preferences")
      .upsert(rows, { onConflict: "user_id,question_key" });
    if (error) throwSupabaseError(error, "error");
    return { success: true, text: data.text, locked_at: nowIso };
  });

const deleteHabitSchema = z.object({
  reason: z.enum(["too_hard", "wrong_habit", "not_right_time", "other", "unspecified"]),
  reason_text: z.string().trim().max(500).nullable().optional(),
});

export const deleteHabit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => deleteHabitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    // Read the previous text so we can audit it.
    const { data: prev } = await context.supabase
      .from("user_preferences")
      .select("answer")
      .eq("user_id", context.userId)
      .eq("question_key", HABIT_TEXT_KEY)
      .maybeSingle();
    const previousText =
      typeof prev?.answer === "string" ? prev.answer : prev?.answer ? JSON.stringify(prev.answer) : null;

    const { data: deleted, error } = await context.supabase
      .from("user_preferences")
      .delete()
      .eq("user_id", context.userId)
      .in("question_key", [HABIT_TEXT_KEY, HABIT_LOCKED_AT_KEY, HABIT_ENABLED_KEY])
      .select("question_key");
    if (error) throwSupabaseError(error, "error");
    const deletedCount = deleted?.length ?? 0;
    if (deletedCount === 0 && previousText) {
      throw new Error("Couldn't delete habit, no rows removed");
    }

    // Wipe the user's habit completion logs so a fresh habit starts with a
    // clean 30-day window. `analytics_observations.progress_log_id` has
    // ON DELETE CASCADE, so observations clear automatically; we then kick
    // the analytics-refresh edge fn so results/insights/wellness recompute.
    const { data: deletedLogs, error: logsErr } = await context.supabase
      .from("progress_logs")
      .delete()
      .eq("user_id", context.userId)
      .eq("question_key", "prg_habit_completion")
      .select("id");
    if (logsErr) throwSupabaseError(logsErr, "error");
    const deletedLogsCount = deletedLogs?.length ?? 0;
    if (deletedLogsCount > 0) kickAnalyticsRefresh(context.userId, organisationId);

    void context.supabase.from("audit_log").insert({
      user_id: context.userId,
      event_type: "habit_deleted",
      payload: {
        habit_text: previousText,
        reason: data.reason,
        reason_text: data.reason_text ?? null,
        deleted_logs_count: deletedLogsCount,
      },
    } as never);

    return { success: true, deleted: deletedCount, deleted_logs: deletedLogsCount };
  });