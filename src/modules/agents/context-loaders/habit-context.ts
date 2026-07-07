/**
 * Habit context loader — emits ElevenLabs dynamic variables for the
 * Habit agent. Other agents receive safe empty defaults via the registry,
 * so a shared dashboard variable list never errors with "missing required
 * dynamic variables".
 *
 * The locked habit lives in `agent_routines` (agent_key='habit_agent',
 * routine_key='habit_tracker'). The daily answer lives in `progress_logs`
 * under `question_key='prg_habit_completion'`, value ∈ {"done","partial","not_done"}.
 *
 * Variables produced:
 *   - has_habit           "true" | "false"
 *   - habit_label         custom_text or routine_key, or ""
 *   - habit_status_today  "done" | "partial" | "not_done" | "none"
 *   - already_logged      "true" | "false"
 *   - scheduled_time      "HH:mm" or ""
 *   - channel             "in_app" | "sms" | "whatsapp" | "voice" | ""
 *   - local_time          "HH:mm"
 *   - local_date          "YYYY-MM-DD"
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { todayIsoInZone, isValidIanaTimezone } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

type HabitStatus = "done" | "partial" | "not_done" | "none";

function localTimeHHmm(tz: string | null): string {
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: zone,
  }).format(new Date());
}

function readStatus(answer: unknown): HabitStatus {
  let v: unknown = answer;
  if (v && typeof v === "object" && "value" in (v as Record<string, unknown>)) {
    v = (v as Record<string, unknown>).value;
  }
  if (v === "done" || v === "partial" || v === "not_done") return v;
  return "none";
}

export const getHabitContextFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle();
    const profileTz = (profile?.timezone as string | null | undefined) ?? null;
    const zone = profileTz && isValidIanaTimezone(profileTz) ? profileTz : null;
    const today = todayIsoInZone(zone);

    // The locked habit lives in `user_preferences` under `onb_habit_text`.
    const { data: prefRow } = await supabase
      .from("user_preferences")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", "onb_habit_text")
      .maybeSingle();
    const rawText: unknown = prefRow?.answer;
    const habitLabel = (
      typeof rawText === "string"
        ? rawText
        : rawText && typeof rawText === "object" && "value" in (rawText as Record<string, unknown>)
          ? String((rawText as Record<string, unknown>).value ?? "")
          : ""
    ).trim();
    const hasHabit = habitLabel.length > 0;

    // Optional reminder (separate `habit_reminder` routine, if user set one).
    const { data: reminder } = await supabase
      .from("agent_routines")
      .select("scheduled_time, channel, status")
      .eq("user_id", userId)
      .eq("agent_key", "habit_agent")
      .eq("routine_key", "habit_reminder")
      .maybeSingle();
    const scheduledTime =
      reminder && reminder.status === "active" && typeof reminder.scheduled_time === "string"
        ? (reminder.scheduled_time as string).slice(0, 5)
        : "";
    const channel =
      reminder && reminder.status === "active"
        ? ((reminder.channel as string | null | undefined) ?? "")
        : "";

    // Today's habit answer in progress_logs (single canonical row).
    const { data: logRows } = await supabase
      .from("progress_logs")
      .select("answer, updated_at")
      .eq("user_id", userId)
      .eq("question_key", "prg_habit_completion")
      .eq("log_date", today)
      .order("updated_at", { ascending: false })
      .limit(1);

    let status: HabitStatus = "none";
    for (const row of (logRows ?? []) as Array<{ answer: unknown }>) {
      const s = readStatus(row.answer);
      if (s !== "none") {
        status = s;
        break;
      }
    }

    return {
      has_habit: hasHabit ? "true" : "false",
      habit_label: habitLabel,
      habit_status_today: status,
      already_logged: status === "none" ? "false" : "true",
      scheduled_time: scheduledTime,
      channel,
      local_time: localTimeHHmm(zone),
      local_date: today,
    };
  });

export const EMPTY_HABIT: Record<string, string> = {
  has_habit: "false",
  habit_label: "",
  habit_status_today: "none",
  already_logged: "false",
  scheduled_time: "",
  channel: "",
  local_time: "",
  local_date: "",
};

const cache = new Map<string, { value: Record<string, string>; at: number }>();
const inflight = new Map<string, Promise<Record<string, string>>>();
const TTL_MS = 60_000;

export async function loadHabitContextFor(agentKey: string): Promise<Record<string, string>> {
  const hit = cache.get(agentKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const pending = inflight.get(agentKey);
  if (pending) return pending;
  const promise = (async () => {
    try {
      const ctx = await callAuthedServerFn(getHabitContextFn);
      const value = ctx ?? EMPTY_HABIT;
      cache.set(agentKey, { value, at: Date.now() });
      return value;
    } catch (err) {
      console.error("[habit-context] fetch failed:", err);
      return EMPTY_HABIT;
    }
  })().finally(() => inflight.delete(agentKey));
  inflight.set(agentKey, promise);
  return promise;
}
