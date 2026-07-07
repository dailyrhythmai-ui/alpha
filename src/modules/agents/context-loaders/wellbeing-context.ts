/**
 * Wellbeing context loader — emits ElevenLabs dynamic variables for Ellen
 * (wellbeing_agent). Pulls today's wellness snapshot from agent_daily_metrics
 * + progress_logs. Other agents get safe empty defaults via the registry.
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

function localHHmm(iso: string | null, tz: string | null): string {
  if (!iso) return "";
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: zone,
    }).format(new Date(iso));
  } catch {
    return "";
  }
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

/**
 * Build a short, realistic "what to do next" hint Ellen can drop into a
 * reply without guessing. Deterministic — no LLM call. Combines day-part
 * with remaining kcal / glasses so 9pm with 200 kcal left never produces
 * an 800 kcal dinner suggestion.
 */
function buildRecommendationHint(input: {
  dayPart: string;
  caloriesRemaining: number;
  hydrationRemaining: number;
  activityKcalToday: number;
  hasTargets: boolean;
}): string {
  if (!input.hasTargets) {
    return "Profile incomplete, ask the user for height / weight / activity level before suggesting targets.";
  }
  const parts: string[] = [];
  // Hydration prompt — most time-sensitive, cheapest win.
  if (input.hydrationRemaining >= 4) {
    parts.push(
      `Hydration is behind (${input.hydrationRemaining} glasses to go), suggest one glass of water now.`,
    );
  } else if (input.hydrationRemaining > 0 && input.dayPart === "evening") {
    parts.push(`Only ${input.hydrationRemaining} glass(es) left, finish before bed.`);
  }
  // Calorie / meal guidance scaled to day-part.
  const kcal = input.caloriesRemaining;
  switch (input.dayPart) {
    case "morning":
      if (kcal > 400)
        parts.push(
          `Suggest a ${Math.min(500, Math.round(kcal * 0.3))} kcal breakfast (oats, eggs, fruit).`,
        );
      break;
    case "midday":
      if (kcal > 400)
        parts.push(
          `Suggest a ${Math.min(700, Math.round(kcal * 0.4))} kcal lunch (protein + veg + complex carb).`,
        );
      break;
    case "afternoon":
      if (kcal > 200 && kcal < 600)
        parts.push(
          `Suggest a light ${Math.min(250, Math.round(kcal * 0.5))} kcal snack, fruit, yoghurt or nuts.`,
        );
      break;
    case "evening":
      if (kcal > 300)
        parts.push(
          `Suggest a ${Math.min(600, kcal)} kcal dinner, keep it balanced and finish 2h before bed.`,
        );
      else if (kcal > 0 && kcal <= 300)
        parts.push(
          `Only ${kcal} kcal left today, suggest a small protein-led snack, not a full meal.`,
        );
      else if (kcal <= 0)
        parts.push(`Already at target, recommend herbal tea or water instead of more food.`);
      break;
    case "night":
      parts.push(`Late hour, avoid suggesting meals. Recommend water and winding down for sleep.`);
      break;
  }
  // Activity prompt — only if user hasn't moved much yet today.
  if (
    input.activityKcalToday < 100 &&
    (input.dayPart === "morning" || input.dayPart === "midday" || input.dayPart === "afternoon")
  ) {
    parts.push("No real movement logged yet, offer a 10-minute walk as an easy win.");
  }
  return parts.length > 0
    ? parts.join(" ")
    : "User is on track, acknowledge progress and ask how they're feeling.";
}

function toNum(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  if (raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)) {
    return toNum((raw as Record<string, unknown>).value);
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

export const getWellbeingContextFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("timezone, height_cm, weight_kg, date_of_birth")
      .eq("user_id", userId)
      .maybeSingle();
    const profileTz = (profile?.timezone as string | null | undefined) ?? null;
    const zone = profileTz && isValidIanaTimezone(profileTz) ? profileTz : null;
    const today = todayIsoInZone(zone);
    const { data: actPref } = await supabase
      .from("user_preferences")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", "onb_activity_level")
      .maybeSingle();
    const activityLevel = toText(actPref?.answer);
    const profileComplete = Boolean(
      profile?.height_cm && profile?.weight_kg && profile?.date_of_birth,
    );

    const { data: metrics } = await supabase
      .from("agent_daily_metrics")
      .select("metrics")
      .eq("user_id", userId)
      .eq("agent_key", "wellbeing_agent")
      .eq("log_date", today)
      .maybeSingle();
    const m = (metrics?.metrics as Record<string, unknown> | null | undefined) ?? {};
    const mProfile = (m.profile as Record<string, unknown> | undefined) ?? {};
    const wellnessScore = toNum(m.wellnessScore);
    const bmr = toNum(mProfile.bmrKcal);
    const tdee = toNum(mProfile.tdeeKcal);
    const calorieTarget = toNum(mProfile.calorieTargetKcal ?? mProfile.tdeeKcal);
    const hydrationTarget = toNum(mProfile.waterTargetGlasses) || 8;
    const proteinTarget = toNum(mProfile.proteinTargetG);

    const { data: rows } = await supabase
      .from("progress_logs")
      .select("question_key, answer, created_at")
      .eq("user_id", userId)
      .eq("log_date", today)
      .in("question_key", [
        "prg_meal_kcal",
        "prg_activity_kcal",
        "prg_water_glasses",
        "prg_mood_status",
        "prg_mood_status",
      ])
      .order("created_at", { ascending: true });

    let calories = 0;
    let activityKcal = 0;
    let waterGlasses = 0;
    let mood = "";
    let lastFoodAt: string | null = null;
    let lastActivityAt: string | null = null;
    let lastWaterAt: string | null = null;
    for (const row of (rows ?? []) as Array<{
      question_key: string;
      answer: unknown;
      created_at: string;
    }>) {
      if (row.question_key === "prg_meal_kcal") {
        calories += toNum(row.answer);
        lastFoodAt = row.created_at;
      } else if (row.question_key === "prg_activity_kcal") {
        activityKcal += toNum(row.answer);
        lastActivityAt = row.created_at;
      } else if (row.question_key === "prg_water_glasses") {
        waterGlasses += toNum(row.answer);
        lastWaterAt = row.created_at;
      } else if (row.question_key === "prg_mood_status") {
        const v = toText(row.answer);
        if (v) mood = v;
      }
    }

    const localTime = localTimeHHmm(zone);
    const caloriesRemaining = calorieTarget
      ? Math.max(0, Math.round(calorieTarget + activityKcal - calories))
      : 0;
    const hydrationRemaining = Math.max(0, hydrationTarget - waterGlasses);

    // Top active wellbeing insight (highest priority_score), so Ellen can
    // reference what the analytics pipeline already surfaced instead of
    // re-deriving it. Domain filter mirrors
    // `read_analytics_insights({ source_domain: "wellbeing" })`.
    const { data: insightRows } = await supabase
      .from("analytics_insights")
      .select("title, body, severity")
      .eq("user_id", userId)
      .eq("status", "active")
      .eq("source_domain", "wellbeing")
      .is("dismissed_at", null)
      .order("priority_score", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(1);
    const topInsight = insightRows?.[0] ?? null;

    const dayPart = dayPartFromHHmm(localTime);
    const recommendationHint = buildRecommendationHint({
      dayPart,
      caloriesRemaining,
      hydrationRemaining,
      activityKcalToday: activityKcal,
      hasTargets: Boolean(calorieTarget && bmr),
    });

    return {
      local_time: localTime,
      local_date: today,
      day_part: dayPart,
      wellness_score_today: wellnessScore ? String(Math.round(wellnessScore)) : "",
      bmr: bmr ? String(Math.round(bmr)) : "",
      tdee: tdee ? String(Math.round(tdee)) : "",
      calorie_target: calorieTarget ? String(Math.round(calorieTarget)) : "",
      calories_remaining: String(caloriesRemaining),
      protein_target_g: proteinTarget ? String(Math.round(proteinTarget)) : "",
      hydration_target: String(hydrationTarget),
      hydration_remaining: String(hydrationRemaining),
      calories_logged_today: String(Math.round(calories)),
      activity_kcal_today: String(Math.round(activityKcal)),
      water_glasses_today: String(waterGlasses),
      mood_today: mood,
      last_water_at: localHHmm(lastWaterAt, zone),
      last_food_at: localHHmm(lastFoodAt, zone),
      last_activity_at: localHHmm(lastActivityAt, zone),
      activity_level: activityLevel,
      profile_complete: profileComplete ? "true" : "false",
      recommendation_hint: recommendationHint,
      top_insight_title: topInsight?.title ?? "",
      top_insight_body: topInsight?.body ?? "",
      top_insight_severity: topInsight?.severity ?? "",
    };
  });

export const EMPTY_WELLBEING: Record<string, string> = {
  local_time: "",
  local_date: "",
  day_part: "",
  wellness_score_today: "",
  bmr: "",
  tdee: "",
  calorie_target: "",
  calories_remaining: "0",
  protein_target_g: "",
  hydration_target: "8",
  hydration_remaining: "8",
  calories_logged_today: "0",
  activity_kcal_today: "0",
  water_glasses_today: "0",
  mood_today: "",
  last_water_at: "",
  last_food_at: "",
  last_activity_at: "",
  activity_level: "",
  profile_complete: "false",
  recommendation_hint: "",
  top_insight_title: "",
  top_insight_body: "",
  top_insight_severity: "",
};

const cache = new Map<string, { value: Record<string, string>; at: number }>();
const inflight = new Map<string, Promise<Record<string, string>>>();
const TTL_MS = 60_000;

export async function loadWellbeingContextFor(agentKey: string): Promise<Record<string, string>> {
  const hit = cache.get(agentKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const pending = inflight.get(agentKey);
  if (pending) return pending;
  const promise = (async () => {
    try {
      const ctx = await callAuthedServerFn(getWellbeingContextFn);
      const value = ctx ?? EMPTY_WELLBEING;
      cache.set(agentKey, { value, at: Date.now() });
      return value;
    } catch (err) {
      console.error("[wellbeing-context] fetch failed:", err);
      return EMPTY_WELLBEING;
    }
  })().finally(() => inflight.delete(agentKey));
  inflight.set(agentKey, promise);
  return promise;
}
