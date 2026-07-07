import {
  Activity,
  Bed,
  Briefcase,
  Clock,
  Droplets,
  Moon,
  Smile,
  Sparkles,
  Sunrise,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";

const ICON_BY_KEY: Record<string, LucideIcon> = {
  prg_hydration_status: Droplets,
  prg_nutrition_status: Utensils,
  prg_activity_status: Activity,
  prg_extra_activity: Activity,
  prg_outdoor_feeling: Sparkles,
  prg_mood_status: Smile,
  prg_mood_tags: Smile,
  prg_wake_up_status: Sunrise,
  prg_wake_up_actual: Clock,
  prg_sleep_status: Moon,
  prg_wind_down_actual: Moon,
  prg_wind_down_on_time: Bed,
  prg_working_today: Briefcase,
  prg_working_from_home: Briefcase,
  prg_work_style_default: Briefcase,
  prg_work_start_actual: Clock,
  prg_departure_time: Clock,
  prg_home_arrival_time: Clock,
  prg_commute_on_time: Clock,
  prg_arrived_work_on_time: Clock,
  prg_left_work_on_time: Clock,
};

const ICON_BY_NAME: Record<string, LucideIcon> = {
  droplets: Droplets,
  utensils: Utensils,
  activity: Activity,
  sparkles: Sparkles,
  smile: Smile,
  sunrise: Sunrise,
  moon: Moon,
  bed: Bed,
  briefcase: Briefcase,
  clock: Clock,
};

export function getQuestionIcon(
  key: string,
  metadata?: { [k: string]: JsonValue | undefined },
): LucideIcon | null {
  const named = metadata?.icon;
  if (typeof named === "string" && ICON_BY_NAME[named.toLowerCase()]) {
    return ICON_BY_NAME[named.toLowerCase()];
  }
  if (key.endsWith("_actual") || key.endsWith("_time")) return Clock;
  return ICON_BY_KEY[key] ?? null;
}

export type FeelingTone = "good" | "okay" | "bad" | "neutral";

export interface FeelingMeta {
  descriptor: string;
  tone: FeelingTone;
  label?: string;
}

const TONE_BY_VALUE: Record<string, FeelingTone> = {
  good: "good",
  okay: "okay",
  bad: "bad",
  great: "good",
  rough: "bad",
  cold: "bad",
  hot: "bad",
  productive: "good",
  tough: "bad",
};

/**
 * Tone classification for `prg_mood_tags` values. The Home "How are you now?"
 * card renders these chips and uses this map to (a) tint each selected chip
 * with the matching tone and (b) build a live good/okay/bad tally that rolls
 * up into the same three buckets the rest of the app already uses.
 */
export const MOOD_TAG_TONE: Record<string, FeelingTone> = {
  happy: "good",
  calm: "good",
  focused: "good",
  energised: "good",
  energized: "good",
  great: "good",
  alright: "okay",
  tired: "okay",
  anxious: "bad",
  low: "bad",
};

export function getMoodTagTone(value: string): FeelingTone {
  return MOOD_TAG_TONE[value.toLowerCase()] ?? "neutral";
}

const DEFAULT_DESCRIPTORS: Record<string, string> = {
  good: "Felt great",
  okay: "Alright",
  bad: "Rough",
  great: "Felt great",
  rough: "Rough",
};

const DESCRIPTORS_BY_KEY: Record<string, Record<string, string>> = {
  prg_hydration_status: { good: "Drank plenty", okay: "Could've had more", bad: "Barely any" },
  prg_nutrition_status: { good: "Healthy eating", okay: "Not great", bad: "Poorly" },
  prg_activity_status: { good: "Extra activity", okay: "Normal activity", bad: "No activity" },
    prg_wake_up_status: { good: "Refreshed", okay: "Bit groggy", bad: "Rough start" },
  prg_sleep_status: { good: "Slept well", okay: "Average", bad: "Rough night" },
  prg_mood_status: { good: "Feeling great", okay: "Alright", bad: "Struggling" },
  prg_commute_status: { good: "Smooth", okay: "Okay", bad: "Stressful" },
  prg_outdoor_feeling: { good: "Comfortable", cold: "Bundled up", hot: "Too warm" },
  prg_work_style_default: { productive: "Productive", okay: "Normal", tough: "Tough" },
};

const LABEL_BY_KEY: Record<string, Record<string, string>> = {
  prg_work_style_default: { productive: "Good", okay: "Okay", tough: "Bad" },
};

export function getFeelingMeta(key: string, value: string): FeelingMeta {
  const desc = DESCRIPTORS_BY_KEY[key]?.[value] ?? DEFAULT_DESCRIPTORS[value] ?? "";
  const label = LABEL_BY_KEY[key]?.[value];
  return { descriptor: desc, tone: TONE_BY_VALUE[value] ?? "neutral", label };
}

export function isFeelingStyle(question: QuestionPlanItem): boolean {
  const opts = question.options ?? [];
  if (opts.length !== 3) return false;
  const set = new Set(opts.map((o) => o.value));
  const goodOkayBad = set.has("good") && set.has("okay") && set.has("bad");
  const greatOkayRough = set.has("great") && set.has("okay") && set.has("rough");
  const goodColdHot = set.has("good") && set.has("cold") && set.has("hot");
  const productiveOkayTough = set.has("productive") && set.has("okay") && set.has("tough");
  return goodOkayBad || greatOkayRough || goodColdHot || productiveOkayTough;
}

/** Wellness Help-sheet category for the three feeling-style wellness questions. */
export type WellnessHelpCategory = "hydration" | "food" | "activity";

const HELP_KEY_MAP: Record<string, WellnessHelpCategory> = {
  prg_hydration_status: "hydration",
  prg_nutrition_status: "food",
  prg_activity_status: "activity",
};

export function getHelpCategory(key: string): WellnessHelpCategory | null {
  return HELP_KEY_MAP[key] ?? null;
}

/** Boolean keys that should render as iOS toggle (inline) rather than Yes/No chips. */
const IOS_TOGGLE_KEYS = new Set<string>(["prg_working_today", "prg_working_from_home"]);

export function isIosToggleStyle(key: string): boolean {
  return IOS_TOGGLE_KEYS.has(key);
}

/**
 * Fallback visibility rules used when DB metadata.visible_when isn't seeded.
 * Returns true if the question should be HIDDEN given current answers.
 */
export function isHiddenByFallback(key: string, answers: Record<string, unknown>): boolean {
  const working = answers["prg_working_today"];
  const wfh = answers["prg_working_from_home"];
  // Hide every work follow-up until user explicitly says they ARE working today.
  if (
    working !== true &&
    key.startsWith("prg_") &&
    key !== "prg_working_today" &&
    isWorkKey(key)
  ) {
    return true;
  }
  // Hide commute / departure / home-arrival only when WFH is explicitly true.
  // (Office workers — wfh === false or undefined — still see them, but they're optional.)
  if (wfh === true && WFH_HIDDEN.has(key)) return true;
  return false;
}

const WORK_KEYS = new Set([
  "prg_working_from_home",
  "prg_work_style_default",
  "prg_commute_on_time",
  "prg_commute_status",
  "prg_departure_time",
  "prg_arrived_work_on_time",
  "prg_work_start_actual",
  "prg_left_work_on_time",
  "prg_left_work_time",
  "prg_got_home_on_time",
  "prg_home_arrival_time",
]);
function isWorkKey(key: string): boolean {
  return WORK_KEYS.has(key);
}

const WFH_HIDDEN = new Set([
  "prg_commute_on_time",
  "prg_commute_status",
  "prg_departure_time",
  "prg_got_home_on_time",
  "prg_home_arrival_time",
]);

/**
 * When a parent toggle changes, return the question_keys whose saved answers
 * should be cleared because they are now hidden / contradictory.
 *
 * - `prg_working_today` → false: clear every work follow-up.
 * - `prg_working_from_home` → true: clear commute / departure / home-arrival.
 */
export function getCascadeClearKeys(
  key: string,
  nextValue: unknown,
  currentAnswers: Record<string, unknown>,
): string[] {
  const hasAnswer = (k: string) => {
    const v = currentAnswers[k];
    return v !== undefined && v !== null;
  };
  if (key === "prg_working_today" && nextValue === false) {
    return Array.from(WORK_KEYS).filter(hasAnswer);
  }
  if (key === "prg_working_from_home" && nextValue === true) {
    return Array.from(WFH_HIDDEN).filter(hasAnswer);
  }
  return [];
}

/**
 * Question keys defined in the DB but not rendered on the Progress page —
 * fallback text fields that the Wellness UI replaces with numeric inputs,
 * and the optional "extra activity" toggle that isn't surfaced yet.
 * They must not block section completion.
 */
const UNRENDERED_KEYS = new Set([
  "prg_extra_activity",
  "prg_extra_activity_detail",
  "prg_water_text",
  "prg_meal_text",
  "prg_activity_text",
]);

export function isUnrenderedQuestion(key: string): boolean {
  return UNRENDERED_KEYS.has(key);
}
