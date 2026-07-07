/**
 * Edit / delete server fns for Aria & Ellen wellbeing rows.
 *
 * Aria/Ellen log free-text wellbeing entries to dedicated `_text` keys
 * (`prg_meal_text`, `prg_activity_text`, `prg_water_text`) — one
 * `progress_logs` row per entry — separate from the structured
 * `prg_meal_kcal` / `prg_activity_kcal` / `prg_water_glasses` rows that
 * `logWellbeingEntry` mutates. This file owns mutation of those agent
 * text rows so the Progress page can offer Edit/Delete on them.
 *
 * Both fns are user-scoped via RLS (the auth-middleware client) and
 * key-scoped via an explicit allow-list so the row id can't be
 * repurposed to mutate arbitrary `progress_logs` data.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { throwSupabaseError } from "@/server/features/errors";
import { kickAnalyticsRefresh } from "@/server/lib/kickAnalyticsRefresh";

const AGENT_TEXT_KEYS = [
  "prg_meal_text",
  "prg_activity_text",
  "prg_water_text",
] as const;
type AgentTextKey = (typeof AGENT_TEXT_KEYS)[number];

const updateSchema = z.object({
  entryId: z.string().uuid(),
  note: z.string().trim().min(1).max(500),
  amount: z.number().finite().min(0).max(5000),
  minutes: z.number().finite().min(0).max(24 * 60).optional(),
});

const deleteSchema = z.object({
  entryId: z.string().uuid(),
});

/**
 * Update an agent free-text wellbeing row in place:
 * - `answer` ← new text
 * - `metadata.ai_estimate.kcal | glasses` ← new amount
 * - `metadata.ai_estimate.minutes` ← optional (activity only)
 *
 * Existing `ai_estimate` fields (e.g. items, type, confidence) are
 * preserved.
 */
export const updateAgentTextEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => updateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: row, error: readErr } = await supabase
      .from("progress_logs")
      .select("id, question_key, metadata, organisation_id")
      .eq("id", data.entryId)
      .eq("user_id", userId)
      .maybeSingle();
    if (readErr) throwSupabaseError(readErr, "Read entry failed");
    if (!row) throw new Error("Entry not found");

    const qk = row.question_key as string;
    if (!(AGENT_TEXT_KEYS as readonly string[]).includes(qk)) {
      throw new Error("Not an agent text entry");
    }
    const key = qk as AgentTextKey;

    const prevMeta = (row.metadata as Record<string, unknown> | null) ?? {};
    const prevAi = (prevMeta.ai_estimate as Record<string, unknown> | undefined) ?? {};
    const nextAi: Record<string, unknown> = { ...prevAi };
    if (key === "prg_water_text") {
      nextAi.glasses = data.amount;
    } else {
      nextAi.kcal = data.amount;
      if (key === "prg_activity_text" && typeof data.minutes === "number") {
        nextAi.minutes = data.minutes;
      }
    }

    const nextMeta: Record<string, unknown> = {
      ...prevMeta,
      ai_estimate: nextAi,
      edited_by_user_at: new Date().toISOString(),
    };

    const { error: updErr } = await supabase
      .from("progress_logs")
      .update({ answer: data.note, metadata: nextMeta as never })
      .eq("id", row.id)
      .eq("user_id", userId);
    if (updErr) throwSupabaseError(updErr, "Update entry failed");

    if (row.organisation_id) {
      kickAnalyticsRefresh(userId, row.organisation_id as string);
    }
    return { ok: true as const };
  });

/** Delete one agent free-text row, scoped to the current user. */
export const deleteAgentTextEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => deleteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: row, error: readErr } = await supabase
      .from("progress_logs")
      .select("id, question_key, organisation_id")
      .eq("id", data.entryId)
      .eq("user_id", userId)
      .maybeSingle();
    if (readErr) throwSupabaseError(readErr, "Read entry failed");
    if (!row) throw new Error("Entry not found");

    const qk = row.question_key as string;
    if (!(AGENT_TEXT_KEYS as readonly string[]).includes(qk)) {
      throw new Error("Not an agent text entry");
    }

    const { error: delErr } = await supabase
      .from("progress_logs")
      .delete()
      .eq("id", row.id)
      .eq("user_id", userId);
    if (delErr) throwSupabaseError(delErr, "Delete entry failed");

    if (row.organisation_id) {
      kickAnalyticsRefresh(userId, row.organisation_id as string);
    }
    return { ok: true as const };
  });