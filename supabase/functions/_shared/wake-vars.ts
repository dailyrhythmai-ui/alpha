// deno-lint-ignore-file no-explicit-any
//
// Wake-up dynamic variables for outbound voice (Twilio + ElevenLabs).
// Mirrors src/modules/agents/context-loaders/wake-context.ts so server-fn
// inbound and outbound voice send the SAME variables. Keep both in sync.
import { todayIsoInZone, resolveUserTimezone } from "./local-date.ts";

function localTimeHHmm(zone: string): string {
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

export const EMPTY_WAKE_VARS: Record<string, string> = {
  planned_wake_time: "",
  local_time: "",
  local_date: "",
  brief_type: "",
  has_active_habit: "false",
  habit_label: "",
  already_logged: "false",
};

export async function buildWakeVars(sb: any, userId: string): Promise<Record<string, string>> {
  try {
    const zone = await resolveUserTimezone(sb, userId, null);
    const today = todayIsoInZone(zone);

    const { data: rows } = await sb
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

    const { data: briefPref } = await sb
      .from("user_preferences")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", "onb_wake_brief_type")
      .maybeSingle();
    const briefType =
      (coerceTimeString(briefPref?.answer as unknown) || "motivational").toString();

    const { data: habit } = await sb
      .from("agent_routines")
      .select("routine_key, custom_text")
      .eq("user_id", userId)
      .eq("agent_key", "habit_agent")
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    const habitLabel =
      ((habit?.custom_text as string | null | undefined) ?? "").trim() ||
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
  } catch (_err) {
    return EMPTY_WAKE_VARS;
  }
}