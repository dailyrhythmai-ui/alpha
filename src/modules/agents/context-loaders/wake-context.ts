/**
 * Wake-up context loader — emits ElevenLabs dynamic variables for Dawn
 * (wake_up_agent). Only attached when agent_key === "wake_up_agent"; other
 * agents receive safe empty defaults from bindings.ts so a shared dashboard
 * variable list never errors with "missing required dynamic variables".
 *
 * Variables produced:
 *   - planned_wake_time   "HH:mm"  from progress_logs onb_wake_up_time today
 *   - local_time          "HH:mm"  user's current local time
 *   - local_date          "YYYY-MM-DD" user's local calendar day
 *   - brief_type          "motivational" (hint only — Dawn writes the line)
 *   - has_active_habit    "true" | "false"
 *   - habit_label         habit's custom_text or routine_key, or ""
 *   - already_logged      "true" | "false"  prg_wake_up_actual today
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { todayIsoInZone, isValidIanaTimezone } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

function localTimeHHmm(tz: string | null): string {
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: zone,
  }).format(new Date());
}

function coerceTimeString(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)) {
    const v = (raw as Record<string, unknown>).value;
    if (typeof v === "string") return v;
  }
  return "";
}

export const getWakeContextFn = createServerFn({ method: "GET" })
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

    // planned_wake_time + already_logged from today's progress_logs
    const { data: rows } = await supabase
      .from("progress_logs")
      .select("question_key, answer")
      .eq("user_id", userId)
      .eq("log_date", today)
      .in("question_key", ["onb_wake_up_time", "prg_wake_up_actual"]);

    let plannedWakeTime = "";
    let alreadyLogged = false;
    for (const row of (rows ?? []) as Array<{ question_key: string; answer: unknown }>) {
      if (row.question_key === "onb_wake_up_time") {
        plannedWakeTime = coerceTimeString(row.answer);
      } else if (row.question_key === "prg_wake_up_actual") {
        alreadyLogged = !!coerceTimeString(row.answer);
      }
    }

    // brief_type — user_preferences row written by Dawn / onboarding.
    const { data: briefPref } = await supabase
      .from("user_preferences")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", "onb_wake_brief_type")
      .maybeSingle();
    const briefType =
      (coerceTimeString(briefPref?.answer as unknown) || "motivational").toString();

    // Active habit (separate routine owned by habit_agent)
    const { data: habit } = await supabase
      .from("agent_routines")
      .select("routine_key, custom_text")
      .eq("user_id", userId)
      .eq("agent_key", "habit_agent")
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    const habitLabel =
      (habit?.custom_text as string | null | undefined)?.trim() ||
      (habit?.routine_key as string | null | undefined) ||
      "";

    return {
      planned_wake_time: plannedWakeTime,
      local_time: localTimeHHmm(zone),
      local_date: today,
      brief_type: briefType,
      has_active_habit: habit ? "true" : "false",
      habit_label: habitLabel,
      already_logged: alreadyLogged ? "true" : "false",
    };
  });

const EMPTY: Record<string, string> = {
  planned_wake_time: "",
  local_time: "",
  local_date: "",
  brief_type: "",
  has_active_habit: "false",
  habit_label: "",
  already_logged: "false",
};

export async function loadWakeContextFor(_agentKey: string): Promise<Record<string, string>> {
  try {
    const ctx = await callAuthedServerFn(getWakeContextFn);
    if (!ctx) return EMPTY;
    return {
      planned_wake_time: ctx.planned_wake_time,
      local_time: ctx.local_time,
      local_date: ctx.local_date,
      brief_type: ctx.brief_type,
      has_active_habit: ctx.has_active_habit,
      habit_label: ctx.habit_label,
      already_logged: ctx.already_logged,
    };
  } catch (err) {
    console.error("[wake-context] fetch failed:", err);
    return EMPTY;
  }
}
