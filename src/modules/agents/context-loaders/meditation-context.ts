/**
 * Meditation context loader — emits ElevenLabs dynamic variables for medi
 * (meditation_agent). Other agents receive safe empty defaults via the
 * registry, so a shared dashboard variable list never errors.
 *
 * Variables produced:
 *   - local_time, local_date              user's calendar day + clock
 *   - planned_meditation_minutes          from agent_routines.metadata.minutes
 *   - scheduled_session_time              agent_routines.scheduled_time ("HH:mm")
 *   - minutes_today                       sum of today's prg_meditation_minutes
 *   - sessions_today                      count of today's meditation entries
 *   - last_technique                      most recent prg_meditation_technique value (today)
 *   - mood_before_today / mood_after_today  most recent pre/post mood (today)
 *   - already_meditated_today             "true" | "false"
 *   - last_session_days_ago               days since most recent log, or ""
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

function dayPartFromHHmm(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  if (!Number.isFinite(h)) return "";
  if (h < 5) return "night";
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 18) return "afternoon";
  if (h < 22) return "evening";
  return "night";
}

function toMinutes(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  if (raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)) {
    return toMinutes((raw as Record<string, unknown>).value);
  }
  return 0;
}

function toText(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)) {
    const v = (raw as Record<string, unknown>).value;
    if (typeof v === "string") return v;
  }
  return "";
}

/**
 * Build a short, realistic "what to do next" hint medi can drop into a
 * reply without guessing. Deterministic — no LLM call. Combines day-part
 * with today's progress (already meditated?) + last night's sleep so
 * "9pm with poor sleep" never produces a 30-minute energiser session.
 */
function buildRecommendationHint(input: {
  dayPart: string;
  alreadyMeditated: boolean;
  minutesToday: number;
  plannedMinutes: number;
  scheduledTime: string;
  sleepStatusToday: string;
  windDownLoggedToday: boolean;
  sleepLoggedToday: boolean;
}): string {
  const parts: string[] = [];

  // Morning: focus on capturing last night's sleep.
  if (input.dayPart === "morning") {
    if (!input.sleepLoggedToday) {
      parts.push(
        "Ask how they slept last night and log prg_sleep_status (good/okay/bad); optionally prg_sleep_actual for the time.",
      );
    }
    if (!input.alreadyMeditated) {
      parts.push("Offer a 5-minute breath-led wake-up; log prg_meditation_minutes (technique=breathwork) when done.");
    }
    if (input.sleepStatusToday === "bad") {
      parts.push(
        "Sleep was rough, keep the session gentle; suggest a short body scan, not a fast energiser.",
      );
    }
  } else if (input.dayPart === "midday" || input.dayPart === "afternoon") {
    if (!input.alreadyMeditated) {
      parts.push("Offer a 3-minute reset breath if energy is low; log prg_meditation_minutes (technique=breathwork).");
    } else if (input.minutesToday < input.plannedMinutes) {
      parts.push(
        `Already started, encourage a short top-up to reach the ${input.plannedMinutes}-min plan.`,
      );
    }
  } else if (input.dayPart === "evening") {
    if (input.scheduledTime) {
      parts.push(
        `Wind-down window, guide a ${Math.min(10, input.plannedMinutes || 5)}-min meditation, then ask prg_wind_down_on_time and log prg_wind_down_actual.`,
      );
    } else {
      parts.push("Suggest scheduling a daily wind-down check-in; offer a 5–10 min meditation now.");
    }
  } else if (input.dayPart === "night") {
    if (!input.windDownLoggedToday) {
      parts.push(
        "Late, ask prg_wind_down_on_time and log prg_wind_down_actual; encourage screens-off.",
      );
    }
    parts.push(
      "Avoid energising practices; offer reflection or a slow breath, then end the session.",
    );
  }

  return parts.length > 0
    ? parts.join(" ")
    : "User is on track, acknowledge progress and offer reflection.";
}

export const getMeditationContextFn = createServerFn({ method: "GET" })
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

    const { data: routine } = await supabase
      .from("agent_routines")
      .select("scheduled_time, metadata")
      .eq("user_id", userId)
      .eq("agent_key", "meditation_agent")
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const plannedMinutes = toMinutes(
      (routine?.metadata as Record<string, unknown> | null | undefined)?.minutes,
    );
    const scheduledTime = ((routine?.scheduled_time as string | null) ?? "").slice(0, 5);

    // Today's totals + sleep/wind-down status (if medi already captured them).
    const { data: todayRows } = await supabase
      .from("progress_logs")
      .select("question_key, answer, created_at")
      .eq("user_id", userId)
      .eq("log_date", today)
      .in("question_key", [
        "prg_meditation_minutes",
        "prg_meditation_technique",
        "prg_meditation_mood_before",
        "prg_meditation_mood_after",
        "prg_sleep_status",
        "prg_sleep_actual",
        "prg_wind_down_actual",
        "prg_wind_down_on_time",
      ])
      .order("created_at", { ascending: true });

    let minutesToday = 0;
    let sessionsToday = 0;
    let lastTechnique = "";
    let moodBeforeToday = "";
    let moodAfterToday = "";
    let sleepStatusToday = "";
    let sleepLoggedToday = false;
    let windDownLoggedToday = false;
    for (const row of (todayRows ?? []) as Array<{ question_key: string; answer: unknown }>) {
      if (row.question_key === "prg_meditation_minutes") {
        const m = toMinutes(row.answer);
        if (m > 0) {
          minutesToday += m;
          sessionsToday += 1;
        }
      } else if (row.question_key === "prg_meditation_technique") {
        lastTechnique = toText(row.answer) || lastTechnique;
      } else if (row.question_key === "prg_meditation_mood_before") {
        moodBeforeToday = toText(row.answer) || moodBeforeToday;
      } else if (row.question_key === "prg_meditation_mood_after") {
        moodAfterToday = toText(row.answer) || moodAfterToday;
      } else if (row.question_key === "prg_sleep_status") {
        sleepStatusToday = toText(row.answer);
        sleepLoggedToday = true;
      } else if (row.question_key === "prg_sleep_actual") {
        sleepLoggedToday = true;
      } else if (
        row.question_key === "prg_wind_down_actual" ||
        row.question_key === "prg_wind_down_on_time"
      ) {
        windDownLoggedToday = true;
      }
    }

    // Last session date (any meditation row in the last 30 days)
    const { data: lastRows } = await supabase
      .from("progress_logs")
      .select("log_date")
      .eq("user_id", userId)
      .eq("question_key", "prg_meditation_minutes")
      .order("log_date", { ascending: false })
      .limit(1);
    const lastDate = (lastRows?.[0]?.log_date as string | undefined) ?? null;
    let lastSessionDaysAgo = "";
    if (lastDate) {
      const a = new Date(`${today}T00:00:00Z`).getTime();
      const b = new Date(`${lastDate}T00:00:00Z`).getTime();
      const diff = Math.max(0, Math.round((a - b) / 86_400_000));
      lastSessionDaysAgo = String(diff);
    }

    // Top active meditation insight (highest priority_score), so medi can
    // reference what the analytics pipeline already surfaced. Domain filter
    // mirrors `read_analytics_insights({ source_domain: "meditation" })`.
    const { data: insightRows } = await supabase
      .from("analytics_insights")
      .select("title, body, severity")
      .eq("user_id", userId)
      .eq("status", "active")
      .eq("source_domain", "meditation")
      .is("dismissed_at", null)
      .order("priority_score", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(1);
    const topInsight = insightRows?.[0] ?? null;

    const localTime = localTimeHHmm(zone);
    const dayPart = dayPartFromHHmm(localTime);
    const alreadyMeditated = minutesToday > 0;
    const recommendationHint = buildRecommendationHint({
      dayPart,
      alreadyMeditated,
      minutesToday,
      plannedMinutes: plannedMinutes || 10,
      scheduledTime,
      sleepStatusToday,
      windDownLoggedToday,
      sleepLoggedToday,
    });

    return {
      local_time: localTime,
      local_date: today,
      day_part: dayPart,
      planned_meditation_minutes: plannedMinutes ? String(plannedMinutes) : "",
      scheduled_session_time: scheduledTime,
      minutes_today: String(minutesToday),
      sessions_today: String(sessionsToday),
      last_technique: lastTechnique,
      mood_before_today: moodBeforeToday,
      mood_after_today: moodAfterToday,
      already_meditated_today: alreadyMeditated ? "true" : "false",
      last_session_days_ago: lastSessionDaysAgo,
      sleep_status_today: sleepStatusToday,
      sleep_logged_today: sleepLoggedToday ? "true" : "false",
      wind_down_logged_today: windDownLoggedToday ? "true" : "false",
      recommendation_hint: recommendationHint,
      top_insight_title: topInsight?.title ?? "",
      top_insight_body: topInsight?.body ?? "",
      top_insight_severity: topInsight?.severity ?? "",
    };
  });

export const EMPTY_MEDITATION: Record<string, string> = {
  local_time: "",
  local_date: "",
  day_part: "",
  planned_meditation_minutes: "",
  scheduled_session_time: "",
  minutes_today: "0",
  sessions_today: "0",
  last_technique: "",
  mood_before_today: "",
  mood_after_today: "",
  already_meditated_today: "false",
  last_session_days_ago: "",
  sleep_status_today: "",
  sleep_logged_today: "false",
  wind_down_logged_today: "false",
  recommendation_hint: "",
  top_insight_title: "",
  top_insight_body: "",
  top_insight_severity: "",
};

const cache = new Map<string, { value: Record<string, string>; at: number }>();
const inflight = new Map<string, Promise<Record<string, string>>>();
const TTL_MS = 60_000;

export async function loadMeditationContextFor(agentKey: string): Promise<Record<string, string>> {
  const hit = cache.get(agentKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const pending = inflight.get(agentKey);
  if (pending) return pending;
  const promise = (async () => {
    try {
      const ctx = await callAuthedServerFn(getMeditationContextFn);
      const value = ctx ?? EMPTY_MEDITATION;
      cache.set(agentKey, { value, at: Date.now() });
      return value;
    } catch (err) {
      console.error("[meditation-context] fetch failed:", err);
      return EMPTY_MEDITATION;
    }
  })().finally(() => inflight.delete(agentKey));
  inflight.set(agentKey, promise);
  return promise;
}
