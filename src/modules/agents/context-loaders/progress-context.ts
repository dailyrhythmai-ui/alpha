/**
 * Progress context loader — emits dynamic variables that tell Aria
 * (main_agent) which progress_logs questions are still unanswered for today.
 *
 * Variables produced:
 *   - missing_progress_today  JSON string array (max 15 items) of
 *                             { key, prompt, response_type, phase, options? } for
 *                             unanswered questions on the active progress_page
 *                             set, ordered by question_set_items.order_index.
 *                             `options` (array of { value, label }) is included
 *                             only for single_select / multi_select questions
 *                             so Aria can read out valid choices.
 *   - missing_progress_count  Stringified true total of unanswered questions
 *                             (independent of the 15-item cap).
 *   - current_local_time      "HH:MM" in user's timezone.
 *   - current_local_weekday   e.g. "Monday".
 *   - day_part                early_morning | morning | midday | afternoon |
 *                             evening | night — derived from current_local_time.
 *   - relevant_progress_now   JSON string array (subset of
 *                             missing_progress_today) whose `phase` matches
 *                             the current day_part — a hint to Aria so she
 *                             doesn't ask about wind-down at 8am or last
 *                             night's sleep at 9pm.
 *
 * "Today" is resolved via `todayIsoInZone(user_profiles.timezone)` so it
 * matches the Progress page exactly. Other agents receive empty defaults from
 * bindings.ts so dashboard tools / prompts that reference these variables
 * never error with "missing required dynamic variables".
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { todayIsoInZone, isValidIanaTimezone } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

const MAX_ITEMS = 15;
const PROGRESS_SURFACE_KEY = "progress_page";
const SELECT_TYPES = new Set(["single_select", "multi_select"]);

type DayPart = "early_morning" | "morning" | "midday" | "afternoon" | "evening" | "night";
type Phase = "morning" | "through_day" | "wind_down" | "anytime";

function dayPartFromHour(hour: number): DayPart {
  if (hour < 6) return "early_morning";
  if (hour < 10) return "morning";
  if (hour < 14) return "midday";
  if (hour < 17) return "afternoon";
  if (hour < 21) return "evening";
  return "night";
}

// Map question_definitions.metadata.section → conversation phase.
function phaseForSection(section: string | null | undefined): Phase {
  switch ((section ?? "").trim()) {
    case "Wake Up":
    case "Sleep": // retrospective, logged when waking
      return "morning";
    case "Work":
      return "through_day";
    case "Wind Down":
    case "Reflection":
      return "wind_down";
    default:
      return "anytime";
  }
}

function phasesRelevantTo(dp: DayPart): Set<Phase> {
  switch (dp) {
    case "early_morning":
    case "morning":
      return new Set<Phase>(["morning", "anytime"]);
    case "midday":
    case "afternoon":
      return new Set<Phase>(["through_day", "anytime"]);
    case "evening":
      return new Set<Phase>(["through_day", "wind_down", "anytime"]);
    case "night":
      return new Set<Phase>(["wind_down", "anytime"]);
  }
}

function localClock(zone: string | null): {
  time: string;
  weekday: string;
  dayPart: DayPart;
} {
  const tz = zone ?? "UTC";
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "long",
  });
  const parts = fmt.formatToParts(now);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  return {
    time: `${hour}:${minute}`,
    weekday,
    dayPart: dayPartFromHour(parseInt(hour, 10) || 0),
  };
}

export const getMissingProgressFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // 0. Resolve user's timezone (source of truth = user_profiles.timezone).
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle();
    const profileTz = profile?.timezone as string | null | undefined;
    const zone = profileTz && isValidIanaTimezone(profileTz) ? profileTz : null;

    const clock = localClock(zone);

    // 1. Active progress question set.
    const { data: setRow, error: setErr } = await supabase
      .from("question_sets")
      .select("id, key, version")
      .eq("surface_key", PROGRESS_SURFACE_KEY)
      .eq("status", "active")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (setErr || !setRow) return { items: [], total: 0, clock };

    // 2. Items in that set (ordered) joined to definitions for prompt + type.
    const { data: items } = await supabase
      .from("question_set_items")
      .select(
        "order_index, question_id, question_definitions:question_id(id, key, prompt, response_type, status, metadata)",
      )
      .eq("question_set_id", setRow.id)
      .eq("status", "active")
      .order("order_index", { ascending: true });

    type DefRow = {
      id: string;
      key: string;
      prompt: string;
      response_type: string;
      status: string;
      metadata: unknown;
    } | null;
    const allQuestions = (items ?? [])
      .map((row: { question_definitions: DefRow }) => row.question_definitions)
      .filter((d): d is NonNullable<DefRow> => !!d && d.status === "active");

    if (allQuestions.length === 0) return { items: [], total: 0, clock };

    // 3. Today's logged keys, in the user's local calendar day.
    const today = todayIsoInZone(zone);
    const { data: logged } = await supabase
      .from("progress_logs")
      .select("question_key")
      .eq("user_id", userId)
      .eq("question_set_key", setRow.key)
      .eq("log_date", today);
    const loggedKeys = new Set((logged ?? []).map((r: { question_key: string }) => r.question_key));

    // 4. Diff (preserves order_index from the set query above).
    const missingDefs = allQuestions.filter((q) => !loggedKeys.has(q.key));
    const total = missingDefs.length;
    const cappedDefs = missingDefs.slice(0, MAX_ITEMS);

    // 5. Fetch options only for the select-type questions in the capped slice.
    const selectIds = cappedDefs.filter((q) => SELECT_TYPES.has(q.response_type)).map((q) => q.id);
    const optionsByQuestionId = new Map<string, Array<{ value: string; label: string }>>();
    if (selectIds.length) {
      const { data: opts } = await supabase
        .from("question_options")
        .select("question_id, value, label, order_index, status")
        .in("question_id", selectIds)
        .eq("status", "active")
        .order("order_index", { ascending: true });
      for (const opt of (opts ?? []) as Array<{
        question_id: string;
        value: string;
        label: string;
      }>) {
        const arr = optionsByQuestionId.get(opt.question_id) ?? [];
        arr.push({ value: opt.value, label: opt.label });
        optionsByQuestionId.set(opt.question_id, arr);
      }
    }

    const out = cappedDefs.map((q) => {
      const base: {
        key: string;
        prompt: string;
        response_type: string;
        phase: Phase;
        options?: Array<{ value: string; label: string }>;
      } = {
        key: q.key,
        prompt: q.prompt,
        response_type: q.response_type,
        phase: phaseForSection((q.metadata as { section?: string | null } | null)?.section ?? null),
      };
      if (SELECT_TYPES.has(q.response_type)) {
        base.options = optionsByQuestionId.get(q.id) ?? [];
      }
      return base;
    });

    return { items: out, total, clock };
  });

export async function loadProgressContextFor(_agentKey: string): Promise<Record<string, string>> {
  try {
    const result = await callAuthedServerFn(getMissingProgressFn);
    if (!result) {
      return {
        missing_progress_today: "[]",
        missing_progress_count: "0",
        current_local_time: "",
        current_local_weekday: "",
        day_part: "",
        relevant_progress_now: "[]",
      };
    }
    const { items, total, clock } = result;
    const relevantPhases = phasesRelevantTo(clock.dayPart);
    const relevant = items.filter((i) => relevantPhases.has(i.phase));
    return {
      missing_progress_today: JSON.stringify(items),
      missing_progress_count: String(total),
      current_local_time: clock.time,
      current_local_weekday: clock.weekday,
      day_part: clock.dayPart,
      relevant_progress_now: JSON.stringify(relevant),
    };
  } catch (err) {
    console.error("[progress-context] fetch failed:", err);
    return {
      missing_progress_today: "[]",
      missing_progress_count: "0",
      current_local_time: "",
      current_local_weekday: "",
      day_part: "",
      relevant_progress_now: "[]",
    };
  }
}
