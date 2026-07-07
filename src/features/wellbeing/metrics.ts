/**
 * Pure compute for the Wellbeing agent. No I/O.
 *
 * Formulas (deterministic — agent explanations only, never agent maths):
 *  - BMR: Mifflin–St Jeor (1990).
 *  - TDEE: BMR × generic Physical Activity Level multiplier.
 *      sedentary 1.2 / light 1.375 / moderate 1.55 / very 1.725 / extra 1.9
 *      (standard PAL — NOT attributed to NHS).
 *  - Hydration target: fixed 8 × 250 ml glasses (= 2000 ml). User can
 *    override later. NHS general guidance is 6–8 glasses/day.
 *  - Activity target: round(0.10 × TDEE) kcal/day.
 *  - Daily wellness score: weighted blend of 4 sub-scores, 0–100. BMI is
 *    INTENTIONALLY EXCLUDED — it is a static profile metric the user
 *    can't influence today.
 *      hydration 30% — % of water target (cap 100)
 *      calories  30% — 1 − |logged − target| / target (clamped 0–100)
 *      activity  25% — % of activity kcal target (cap 100)
 *      mood      15% — bad 30 / okay 70 / good 100
 *
 * `formula_version` is stamped on every cached row so we can re-compute
 * historical days when the formula changes.
 */
export const WELLBEING_FORMULA_VERSION = "wellbeing_v1_msj_2026_05";

export type ActivityLevel = "sedentary" | "light" | "moderate" | "very" | "extra";
export type Mood = "good" | "okay" | "bad";

const PAL: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

/** Default daily water target in 250 ml glasses. */
export const DEFAULT_WATER_GLASSES = 8;
export const GLASS_ML = 250;

export interface WellbeingInputs {
  /** From user_profiles. */
  height_cm: number | null;
  weight_kg: number | null;
  date_of_birth: string | null; // ISO yyyy-mm-dd
  gender: string | null; // 'male' | 'female' | other
  activity_level: ActivityLevel | null;
  /** Today's logs. */
  glasses_today: number;
  food_kcal_today: number;
  activity_kcal_today: number;
  mood_today: Mood | null;
}

export interface WellbeingProfile {
  /** Reference only — NOT in the daily score. */
  bmi: number | null;
  bmrKcal: number | null;
  tdeeKcal: number | null;
  /** Defaults to TDEE; no deficit applied unless the user opts in. */
  calorieTargetKcal: number | null;
  waterTargetMl: number;
  waterTargetGlasses: number;
  glassMl: number;
  activityTargetKcal: number;
}

export interface WellbeingToday {
  waterLoggedGlasses: number;
  waterLoggedMl: number;
  foodLoggedKcal: number;
  activityLoggedKcal: number;
  mood: Mood | null;
}

export interface WellbeingRing {
  key: "hydration" | "calories" | "activity";
  label: string;
  value: number | null; // 0–100, null when not computable (e.g. no calorie target yet)
  target: 100;
}

export interface WellbeingMetrics {
  profile: WellbeingProfile;
  today: WellbeingToday;
  rings: WellbeingRing[];
  wellnessScore: number; // 0–100
  breakdown: {
    hydration: number;
    /** null when no calorie target is known (missing profile data) — chart shows a gap instead of a fake 50. */
    calories: number | null;
    activity: number;
    /** null when mood wasn't logged today — chart shows a gap instead of a fake 70. */
    mood: number | null;
  };
  formula_version: string;
}

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export function calcBMI(height_cm: number | null, weight_kg: number | null): number | null {
  if (!height_cm || !weight_kg) return null;
  const m = height_cm / 100;
  return Math.round((weight_kg / (m * m)) * 10) / 10;
}

export function calcBMR_MifflinStJeor(
  height_cm: number | null,
  weight_kg: number | null,
  age: number | null,
  gender: string | null,
): number | null {
  if (!height_cm || !weight_kg || age == null) return null;
  const base = 10 * weight_kg + 6.25 * height_cm - 5 * age;
  const adj = (gender ?? "").toLowerCase() === "female" ? -161 : 5;
  return Math.round(base + adj);
}

export function calcTDEE(bmr: number | null, activity: ActivityLevel | null): number | null {
  if (bmr == null) return null;
  return Math.round(bmr * PAL[activity ?? "sedentary"]);
}

function clamp(x: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, x));
}

function moodScore(mood: Mood | null): number | null {
  if (mood === "good") return 100;
  if (mood === "okay") return 70;
  if (mood === "bad") return 30;
  return null; // unknown → not logged; drops out of the weighted score
}

export function calcWellnessScore(input: WellbeingInputs): WellbeingMetrics {
  const age = ageFromDob(input.date_of_birth);
  const bmi = calcBMI(input.height_cm, input.weight_kg);
  const bmrKcal = calcBMR_MifflinStJeor(input.height_cm, input.weight_kg, age, input.gender);
  const tdeeKcal = calcTDEE(bmrKcal, input.activity_level);
  const calorieTargetKcal = tdeeKcal; // no deficit by default
  const waterTargetGlasses = DEFAULT_WATER_GLASSES;
  const waterTargetMl = waterTargetGlasses * GLASS_ML;
  const activityTargetKcal = tdeeKcal != null ? Math.round(tdeeKcal * 0.1) : 200;

  const waterLoggedGlasses = Math.max(0, input.glasses_today);
  const waterLoggedMl = waterLoggedGlasses * GLASS_ML;
  const foodLoggedKcal = Math.max(0, input.food_kcal_today);
  const activityLoggedKcal = Math.max(0, input.activity_kcal_today);

  const hydrationPct = clamp((waterLoggedGlasses / waterTargetGlasses) * 100);
  const caloriesPct: number | null = calorieTargetKcal
    ? clamp((1 - Math.abs(foodLoggedKcal - calorieTargetKcal) / calorieTargetKcal) * 100)
    : null;
  const activityPct = clamp((activityLoggedKcal / activityTargetKcal) * 100);
  const moodPct = moodScore(input.mood_today);

  // Weighted score over the metrics that actually have a value today.
  // When mood is missing we drop the 0.15 weight rather than substitute a
  // fake 70, then re-normalise so the score stays on the 0–100 scale.
  const parts: Array<[number, number]> = [
    [hydrationPct, 0.3],
    [activityPct, 0.25],
  ];
  if (caloriesPct !== null) parts.push([caloriesPct, 0.3]);
  if (moodPct !== null) parts.push([moodPct, 0.15]);
  const totalWeight = parts.reduce((acc, [, w]) => acc + w, 0);
  const wellnessScore = Math.round(
    parts.reduce((acc, [v, w]) => acc + v * w, 0) / totalWeight,
  );

  return {
    profile: {
      bmi,
      bmrKcal,
      tdeeKcal,
      calorieTargetKcal,
      waterTargetMl,
      waterTargetGlasses,
      glassMl: GLASS_ML,
      activityTargetKcal,
    },
    today: {
      waterLoggedGlasses,
      waterLoggedMl,
      foodLoggedKcal,
      activityLoggedKcal,
      mood: input.mood_today,
    },
    rings: [
      { key: "hydration", label: "Hydration", value: Math.round(hydrationPct), target: 100 },
      { key: "calories", label: "Calories", value: caloriesPct === null ? null : Math.round(caloriesPct), target: 100 },
      { key: "activity", label: "Activity", value: Math.round(activityPct), target: 100 },
    ],
    wellnessScore,
    breakdown: {
      hydration: Math.round(hydrationPct),
      calories: caloriesPct === null ? null : Math.round(caloriesPct),
      activity: Math.round(activityPct),
      mood: moodPct === null ? null : Math.round(moodPct),
    },
    formula_version: WELLBEING_FORMULA_VERSION,
  };
}
