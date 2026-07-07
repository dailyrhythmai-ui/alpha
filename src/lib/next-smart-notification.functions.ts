/**
 * getNextSmartNotification — returns the next time a Smart Notification
 * (from `notification_rules`) will fire for the current user, scoped to one
 * agent (e.g. "wellbeing_agent" or "habit_agent").
 *
 * The home cards use this to render a live "next check-in in Xh Ym" chip,
 * mirroring the countdown SupportHomeCard already shows for the user's
 * scheduled support routine.
 *
 * Resolution mirrors the notification-planner edge fn:
 *   - skip if the per-agent toggle (`app_notifications_enabled_<short>`)
 *     is off in user_preferences
   *   - skip rule_keys that have already fired today (notification_log,
   *     status = 'delivered') so a delivered rule doesn't keep counting down
 *   - habit_reminder uses the user's active habit_agent routine
 *     scheduled_time as the firing minute (the planner only fires when
 *     local_now_min is within ±15 of that time)
 *   - habit_streak_save: anchored to its window_start (rare rule)
 *   - if all today's windows have passed, fall back to tomorrow's first
 *     rule window
 *
 * Returns { nextAt: ISOString | null, ruleKey, title }. nextAt = null means
 * "nothing scheduled" → callers should hide the chip.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { NOTIFICATION_AGENTS } from "@/lib/notification-agents";
import { isValidIanaTimezone, todayIsoInZone, shiftIsoDate } from "@/lib/local-date";

const Input = z.object({
  agentKey: z.string().min(1).max(64),
});

function parseHM(s: string): number {
  const [h, m] = s.slice(0, 5).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function localNowMin(tz: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return parseInt(get("hour"), 10) * 60 + parseInt(get("minute"), 10);
}

/**
 * Build a UTC ISO string for "date <ISO> at HH:MM local in tz".
 * Uses the canonical offset trick: format the candidate UTC instant in
 * the target zone, measure drift, correct once. Good to the minute.
 */
function zonedDateTimeToUtcIso(isoDate: string, minuteOfDay: number, tz: string): string {
  const [y, mo, d] = isoDate.split("-").map(Number);
  const hh = Math.floor(minuteOfDay / 60);
  const mm = minuteOfDay % 60;
  // Pretend the wall time is UTC; then correct for the zone's offset.
  let utcMs = Date.UTC(y, (mo ?? 1) - 1, d ?? 1, hh, mm, 0, 0);
  // Compute what the candidate looks like when rendered in tz; the
  // difference between that and (y,mo,d,hh,mm) is the zone offset.
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const seenMs = Date.UTC(
    parseInt(get("year"), 10),
    parseInt(get("month"), 10) - 1,
    parseInt(get("day"), 10),
    parseInt(get("hour"), 10),
    parseInt(get("minute"), 10),
    0,
    0,
  );
  const offset = seenMs - utcMs; // zone offset for that instant
  utcMs -= offset;
  return new Date(utcMs).toISOString();
}

export const getNextSmartNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const agentKey = data.agentKey;

    // 1. timezone
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle();
    const tzRaw = (profile?.timezone as string | null) ?? null;
    const tz = tzRaw && isValidIanaTimezone(tzRaw) ? tzRaw : "UTC";

    // 2. per-agent toggle from user_preferences (default true if registered)
    const reg = NOTIFICATION_AGENTS.find((a) => a.agent_key === agentKey);
    if (reg) {
      const { data: prefRow } = await supabase
        .from("user_preferences")
        .select("answer")
        .eq("user_id", userId)
        .eq("question_key", reg.pref_key)
        .maybeSingle();
      const enabled =
        prefRow?.answer === undefined || prefRow?.answer === null
          ? reg.default_enabled
          : prefRow.answer === true || prefRow.answer === "true";
      if (!enabled) return { nextAt: null, ruleKey: null, title: null };
    }

    // 3. rules for this agent
    // notification_rules is admin-only read at the DB level; use the
    // service-role client for this trusted lookup.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rulesRaw } = await supabaseAdmin
      .from("notification_rules")
      .select("rule_key, agent_key, window_start, window_end, default_title, enabled")
      .eq("agent_key", agentKey)
      .eq("enabled", true)
      .order("window_start", { ascending: true });
    const rules = (rulesRaw ?? []) as Array<{
      rule_key: string;
      window_start: string;
      window_end: string;
      default_title: string;
    }>;
    if (rules.length === 0) return { nextAt: null, ruleKey: null, title: null };

    const todayIso = todayIsoInZone(tz);

    // 4. already-fired today
    const { data: logRows } = await supabase
      .from("notification_log")
      .select("rule_key, status")
      .eq("user_id", userId)
      .eq("local_date", todayIso)
      .eq("agent_key", agentKey);
    const firedToday = new Set(
      (logRows ?? [])
        .filter((r: { status: string }) => r.status === "delivered")
        .map((r: { rule_key: string }) => r.rule_key),
    );

    // 5. habit_reminder special-case: use the user's habit routine
    // scheduled_time when present, otherwise drop the rule (planner won't
    // fire it without a routine).
    let habitReminderMin: number | null = null;
    let habitCompletedToday = false;
    if (agentKey === "habit_agent") {
      const { data: routine } = await supabase
        .from("agent_routines")
        .select("scheduled_time, status")
        .eq("user_id", userId)
        .eq("agent_key", "habit_agent")
        .eq("status", "active")
        .maybeSingle();
      if (routine?.scheduled_time) habitReminderMin = parseHM(routine.scheduled_time);

      const { data: completion } = await supabase
        .from("progress_logs")
        .select("answer")
        .eq("user_id", userId)
        .eq("question_key", "prg_habit_completion")
        .eq("log_date", todayIso)
        .maybeSingle();
      const ans = completion?.answer;
      habitCompletedToday =
        ans === true ||
        ans === "true" ||
        (typeof ans === "object" && ans !== null && (ans as { completed?: unknown }).completed === true);
    }

    const nowMin = localNowMin(tz);

    type Candidate = { date: string; minute: number; ruleKey: string; title: string };
    const candidates: Candidate[] = [];

    for (const r of rules) {
      if (firedToday.has(r.rule_key)) continue;

      let fireMin = parseHM(r.window_start);
      if (r.rule_key === "habit_reminder") {
        if (habitReminderMin == null) continue;
        if (habitCompletedToday) {
          // Tomorrow's habit reminder
          candidates.push({
            date: shiftIsoDate(todayIso, 1),
            minute: habitReminderMin,
            ruleKey: r.rule_key,
            title: r.default_title,
          });
          continue;
        }
        fireMin = habitReminderMin;
      }

      // Today candidate if still in the future (give 1 min buffer)
      if (fireMin > nowMin) {
        candidates.push({
          date: todayIso,
          minute: fireMin,
          ruleKey: r.rule_key,
          title: r.default_title,
        });
      } else {
        // Already past today → schedule for tomorrow
        candidates.push({
          date: shiftIsoDate(todayIso, 1),
          minute: fireMin,
          ruleKey: r.rule_key,
          title: r.default_title,
        });
      }
    }

    if (candidates.length === 0) return { nextAt: null, ruleKey: null, title: null };

    // Pick the earliest (date, minute)
    candidates.sort((a, b) =>
      a.date === b.date ? a.minute - b.minute : a.date < b.date ? -1 : 1,
    );
    const pick = candidates[0];
    const nextAt = zonedDateTimeToUtcIso(pick.date, pick.minute, tz);
    return { nextAt, ruleKey: pick.ruleKey, title: pick.title };
  });