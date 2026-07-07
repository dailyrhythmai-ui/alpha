// deno-lint-ignore-file no-explicit-any
//
// Support-spine read helpers for the edge-function ACTIONS registry.
//
// All agents (Aria/support, habit, meditation, wake, wellbeing) write
// `prg_*` keys directly via `write_progress_logs`. The legacy
// `sup_* → prg_*` mirror bridge has been retired — this file no longer
// touches `agent_question_mappings`.
//
// What lives here now:
//   - time-window resolution for the support agent (morning/afternoon/evening)
//   - `readAgentOwnedQuestions` — load a question set by `owner_agent_key`
//
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export type SupportTimeWindow = "morning" | "afternoon" | "evening";

/**
 * Pick the support time-window from a 0-23 local hour.
 *  04:00–11:59 → morning
 *  12:00–17:59 → afternoon
 *  18:00–03:59 → evening
 */
export function pickTimeWindow(hourLocal: number): SupportTimeWindow {
  const h = ((hourLocal % 24) + 24) % 24;
  if (h >= 4 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  return "evening";
}

/** Local hour 0-23 in the given IANA zone, computed from `now`. */
export function localHourInZone(tz: string, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
  // "24" can occur in some locales for midnight; normalise.
  const h = parseInt(hourStr, 10);
  return Number.isFinite(h) ? h % 24 : 0;
}

export function setKeyForWindow(window: SupportTimeWindow): string {
  return `support_${window}_v1`;
}

/**
 * Always-appended set returned alongside the time-window set.
 */
export const SUPPORT_TAIL_SET_KEY = "sup_habit_tracker_v1";

/**
 * Read questions owned by an agent (via question_sets.owner_agent_key).
 * Returns the active definitions for the requested set.
 */
export async function readAgentOwnedQuestions(
  admin: SupabaseClient,
  organisationId: string,
  agentKey: string,
  setKey: string,
) {
  const { data: qset, error: setErr } = await admin
    .from("question_sets")
    .select("id, key, version, owner_agent_key, metadata")
    .eq("organisation_id", organisationId)
    .eq("key", setKey)
    .eq("status", "active")
    .maybeSingle();
  if (setErr) throw new Error(setErr.message);
  if (!qset) return { set: null, questions: [] as any[] };
  if ((qset as any).owner_agent_key && (qset as any).owner_agent_key !== agentKey) {
    return { set: null, questions: [] as any[] };
  }

  // Shape `set` for the agent: surface time_window + opening_prompt out of metadata.
  const meta = ((qset as any).metadata ?? {}) as Record<string, unknown>;
  const setShaped = {
    key: (qset as any).key,
    version: (qset as any).version,
    owner_agent_key: (qset as any).owner_agent_key,
    time_window: (meta.time_window as string | undefined) ?? null,
    opening_prompt: (meta.opening_prompt as string | undefined) ?? null,
  };

  const { data: items, error: itemsErr } = await admin
    .from("question_set_items")
    .select("question_id, order_index")
    .eq("question_set_id", (qset as any).id)
    .eq("status", "active")
    .order("order_index", { ascending: true });
  if (itemsErr) throw new Error(itemsErr.message);

  const ids = (items ?? []).map((i: any) => i.question_id);
  if (ids.length === 0) return { set: setShaped, questions: [] };

  const { data: defs, error: defsErr } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, metadata, output_mapping")
    .in("id", ids);
  if (defsErr) throw new Error(defsErr.message);

  // Preserve order_index from items, attach to each question.
  const orderById = new Map<string, number>(
    (items ?? []).map((i: any) => [i.question_id as string, i.order_index as number]),
  );
  const questions = (defs ?? [])
    .map((d: any) => ({
      key: d.key,
      prompt: d.prompt,
      response_type: d.response_type,
      metadata: d.metadata ?? {},
      order_index: orderById.get(d.id) ?? 0,
    }))
    .sort((a: any, b: any) => a.order_index - b.order_index);

  return { set: setShaped, questions };
}
