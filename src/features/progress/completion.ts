import { Brain, Briefcase, CloudMoon, Heart, Moon, Sun, type LucideIcon } from "lucide-react";
import type { JsonValue } from "@/shared/types/questions";
import type { ProgressSection } from "./grouping";
import { compileVisibility } from "@/features/onboarding/visibility";
import { isHiddenByFallback, isUnrenderedQuestion } from "./components/questionMeta";

export const SECTION_ICONS: Record<string, LucideIcon> = {
  "Wake Up": Sun,
  Work: Briefcase,
  Wellness: Heart,
  "Wind Down": CloudMoon,
  Sleep: Moon,
  Reflection: Brain,
};

export function isAnswered(v: JsonValue | undefined): boolean {
  if (v == null) return false;
  if (typeof v === "string") return v.length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

/**
 * Some progress questions are written by feature UIs (e.g. Wellbeing) under
 * different keys than the canonical question definition. Treat these as
 * equivalent when checking section completion.
 */
const ANSWER_ALIASES: Record<string, string[]> = {
  prg_meals_count: ["prg_meal_kcal"],
  prg_movement_minutes: ["prg_activity_kcal"],
  prg_mood_status: ["derived_mood_tone", "prg_mood_tags"],
};

/**
 * iOS-toggle keys whose visual default ("off") is itself a meaningful answer.
 * If the user never taps the toggle, treat the question as answered (= false)
 * for completion purposes only — we don't write anything to the DB.
 */
const IOS_TOGGLE_DEFAULT_FALSE: ReadonlySet<string> = new Set([
  "prg_working_from_home",
]);

/**
 * Work follow-ups (commute / arrival / departure times) — nice-to-have for
 * office workers but never required to mark the Work section complete.
 */
const OPTIONAL_WORK_FOLLOWUPS: ReadonlySet<string> = new Set([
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

/**
 * All non-plan question_keys that the completion check treats as
 * answers-by-alias. Callers building the `answers` map from
 * `progress_logs` should keep rows with these keys even when they are
 * not part of the active Progress plan.
 */
export const ANSWER_ALIAS_SOURCE_KEYS: ReadonlySet<string> = new Set(
  Object.values(ANSWER_ALIASES).flat(),
);

function isQuestionAnswered(key: string, answers: Record<string, JsonValue>): boolean {
  if (isAnswered(answers[key])) return true;
  if (IOS_TOGGLE_DEFAULT_FALSE.has(key) && answers[key] === undefined) return true;
  const aliases = ANSWER_ALIASES[key];
  if (!aliases) return false;
  return aliases.some((alt) => isAnswered(answers[alt]));
}

export function sectionDone(section: ProgressSection, answers: Record<string, JsonValue>): boolean {
  // Drop questions hidden by conditional logic — they can't be answered.
  const answersForVisibility = answers as Record<string, unknown>;
  const visible = section.questions.filter((q) => {
    if (isUnrenderedQuestion(q.key)) return false;
    const compiled = compileVisibility(
      (q.metadata as { visible_when?: unknown; conditional_logic?: unknown })?.visible_when ??
        (q.metadata as { conditional_logic?: unknown })?.conditional_logic,
    );
    if (compiled && !compiled(answersForVisibility)) return false;
    if (isHiddenByFallback(q.key, answersForVisibility)) return false;
    return true;
  });
  const required = visible.filter((q) => q.required !== false);
  const requiredCore = required.filter((q) => !OPTIONAL_WORK_FOLLOWUPS.has(q.key));
  const list = requiredCore.length > 0 ? requiredCore : visible.filter((q) => !OPTIONAL_WORK_FOLLOWUPS.has(q.key));
  return list.length > 0 && list.every((q) => isQuestionAnswered(q.key, answers));
}

export function countDoneSections(
  sections: ProgressSection[],
  answers: Record<string, JsonValue>,
): { done: number; total: number } {
  const total = sections.length;
  const done = sections.filter((s) => sectionDone(s, answers)).length;
  return { done, total };
}
