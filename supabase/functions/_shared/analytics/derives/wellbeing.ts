// Wellbeing derive entry — converts today's hydration / nutrition / activity
// quantities into per-pillar Pcts + good/okay/bad tones using the canonical
// `computeWellbeing` formula. The numeric breakdown is cached in
// `agent_daily_metrics`; the tones are written as `progress_logs` rows with
// source='derived', so the normal analytics pipeline picks them up.

// deno-lint-ignore-file no-explicit-any
import { computeWellbeing, FORMULA_VERSION, type ActivityLevel } from "../../actions.ts";
import type { AgentDeriveContext, AgentDeriveEntry, AgentDeriveOutput, Tone } from "./types.ts";

const PILLAR_TO_BREAKDOWN = {
  hydration: "hydration",
  nutrition: "calories",
  activity: "activity",
} as const;

const PILLAR_TO_CANONICAL = {
  hydration: "wellness.hydration",
  nutrition: "wellness.nutrition",
  activity: "wellness.activity",
} as const;

const PILLAR_TO_DERIVED_QKEY = {
  hydration: "derived_hydration_tone",
  nutrition: "derived_nutrition_tone",
  activity: "derived_activity_tone",
} as const;

const PILLAR_TO_EXPLICIT_QKEYS: Record<string, string[]> = {
  hydration: ["prg_hydration_status"],
  nutrition: ["prg_nutrition_status"],
  activity: ["prg_activity_status"],
};

const QUANT_KEYS = [
  "prg_water_glasses",
  "prg_meal_kcal",
  "prg_activity_kcal",
  "prg_mood_status",
  "prg_water_text",
  "prg_meal_text",
  "prg_activity_text",
];

function toneFromPct(pct: number | null): Tone | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  if (pct >= 85) return "good";
  if (pct >= 55) return "okay";
  return "bad";
}

function normalizeActivityLevel(raw: unknown): ActivityLevel | null {
  if (typeof raw !== "string") return null;
  const v = raw.toLowerCase();
  if (v === "sedentary" || v === "light" || v === "moderate" || v === "very" || v === "extra")
    return v;
  if (v === "active") return "very";
  return null;
}

async function compute(ctx: AgentDeriveContext): Promise<AgentDeriveOutput | null> {
  let glasses = 0;
  let food_kcal = 0;
  let activity_kcal = 0;
  let mood: Tone | null = null;

  const all: any[] = [];
  for (const k of QUANT_KEYS) {
    const rows = ctx.progressLogsByKey.get(k);
    if (rows) all.push(...rows);
  }

  for (const row of all) {
    const k = row.question_key as string;
    const ans = row.answer as unknown;
    const ai = (row.metadata?.ai_estimate ?? null) as
      | { glasses?: number; kcal?: number; minutes?: number }
      | null;
    const num = typeof ans === "number" ? ans : Number(ans);

    if (k === "prg_water_glasses" && Number.isFinite(num)) glasses += num;
    else if (k === "prg_meal_kcal" && Number.isFinite(num)) food_kcal += num;
    else if (k === "prg_activity_kcal" && Number.isFinite(num)) activity_kcal += num;
    else if (k === "prg_mood_status" && (ans === "good" || ans === "okay" || ans === "bad"))
      mood = ans as Tone;
    else if (k === "prg_water_text" && ai && Number.isFinite(Number(ai.glasses)))
      glasses += Number(ai.glasses);
    else if (k === "prg_meal_text" && ai && Number.isFinite(Number(ai.kcal)))
      food_kcal += Number(ai.kcal);
    else if (k === "prg_activity_text" && ai && Number.isFinite(Number(ai.kcal)))
      activity_kcal += Number(ai.kcal);
  }

  if (glasses === 0 && food_kcal === 0 && activity_kcal === 0 && mood === null) return null;

  const profile = ctx.profile;
  const metrics = computeWellbeing({
    height_cm: (profile?.height_cm as number | null) ?? null,
    weight_kg: (profile?.weight_kg as number | null) ?? null,
    date_of_birth: (profile?.date_of_birth as string | null) ?? null,
    gender: (profile?.gender as string | null) ?? null,
    activity_level: normalizeActivityLevel(profile?.activity_level),
    glasses_today: glasses,
    food_kcal_today: food_kcal,
    activity_kcal_today: activity_kcal,
    mood_today: mood,
    nutrition_goal: ((): "lose" | "maintain" | "gain" | null => {
      const v = profile?.nutrition_goal;
      return v === "lose" || v === "maintain" || v === "gain" ? v : null;
    })(),
  });

  const tone_logs = [];
  for (const pillar of ["hydration", "nutrition", "activity"] as const) {
    const pct = metrics.breakdown[PILLAR_TO_BREAKDOWN[pillar]] as number | undefined;
    const tone = toneFromPct(typeof pct === "number" ? pct : null);
    if (!tone) continue;
    tone_logs.push({
      question_key: PILLAR_TO_DERIVED_QKEY[pillar],
      canonical_key: PILLAR_TO_CANONICAL[pillar],
      pillar,
      tone,
      pct: typeof pct === "number" ? pct : null,
      explicit_question_keys: PILLAR_TO_EXPLICIT_QKEYS[pillar],
    });
  }

  return {
    metrics: metrics as unknown as Record<string, unknown>,
    formula_version: metrics.formula_version ?? FORMULA_VERSION,
    tone_logs,
  };
}

export const WELLBEING_DERIVE: AgentDeriveEntry = {
  agent_key: "wellbeing_agent",
  question_set_key: "wellbeing_derived",
  inputs: {
    progress_log_keys: QUANT_KEYS,
    needs_profile: true,
  },
  compute,
};