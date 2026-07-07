import type {
  JsonValue,
  Preference,
  Profile,
  QuestionPlanItem,
  Routine,
} from "@/features/onboarding/types";
import { progressKeyFor } from "./cardLinks";

export type HomeRowEditor =
  | { kind: "profile_text"; field: "first_name" | "timezone" | "locale" }
  | { kind: "profile_field"; field: string; questionKey: string }
  | { kind: "question"; questionKey: string }
  | {
      kind: "routine";
      routineKey: string;
      agentKey: string | null;
      field: "enabled" | "time" | "delivery" | "channel" | "support" | "custom_text";
    };

export interface HomeRow {
  key: string;
  label: string;
  value: string;
  order: number;
  section: string;
  editor: HomeRowEditor;
  /** True when the setting has a real value (not "Not set"). */
  hasValue: boolean;
  /** Linked progress question key, only set when present in the loaded plan. */
  progressKey: string | null;
}

function formatJson(
  value: JsonValue | undefined,
  options?: { trueLabel?: string; falseLabel?: string },
): string {
  const trueLabel = options?.trueLabel ?? "On";
  const falseLabel = options?.falseLabel ?? "Off";
  if (value === null || value === undefined) return "Not set";
  if (typeof value === "boolean") return value ? trueLabel : falseLabel;
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.trim() ? value : "Not set";
  if (Array.isArray(value))
    return value.length ? value.map((entry) => String(entry)).join(", ") : "Not set";
  return "Not set";
}

function profileFieldValue(profile: Profile | null, field: string): JsonValue | undefined {
  if (!profile) return undefined;
  const value = (profile as unknown as Record<string, JsonValue | undefined>)[field];
  return value;
}

function shortLabel(question: QuestionPlanItem): string {
  const meta = question.metadata ?? {};
  const candidate = meta.short_label ?? meta.label ?? meta.title;
  if (typeof candidate === "string" && candidate.trim()) return candidate;
  const prompt = question.prompt.replace(/[?:.!]+$/g, "").trim();
  if (prompt.length <= 32) return prompt;
  return prompt.slice(0, 30).trim() + "…";
}

function sectionFor(question: QuestionPlanItem): string {
  const meta = question.metadata ?? {};
  const candidate = meta.section ?? meta.home_group ?? meta.category;
  if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  return "Other";
}

function valueForQuestion(
  question: QuestionPlanItem,
  preferences: Preference[],
  profile: Profile | null,
  routines: Routine[],
): string {
  const mapping = question.output_mapping ?? {};
  const target = mapping.target;

  if (target === "user_profiles" && mapping.field) {
    return formatJson(profileFieldValue(profile, mapping.field));
  }

  if (target === "agent_routines" && mapping.routine_key) {
    const routine = routines.find((r) => r.routine_key === mapping.routine_key);
    if (!routine) return "Not set";
    if (mapping.field === "enabled") return routine.enabled ? "On" : "Off";
    if (mapping.field === "time")
      return routine.scheduled_time ? routine.scheduled_time.slice(0, 5) : "Not set";
    if (mapping.field === "delivery" || mapping.field === "channel")
      return routine.channel || "Not set";
    if (mapping.field === "support" || mapping.field === "custom_text")
      return routine.custom_text || "Not set";
    return routine.enabled ? "On" : "Off";
  }

  const pref = preferences.find((p) => p.question_key === question.key);
  if (!pref) return "Not set";
  const options = question.options ?? [];
  if (options.length && typeof pref.answer === "string") {
    const match = options.find((option) => option.value === pref.answer);
    if (match) return match.label;
  }
  return formatJson(pref.answer);
}

function editorFor(question: QuestionPlanItem): HomeRowEditor {
  const mapping = question.output_mapping ?? {};
  if (mapping.target === "agent_routines" && mapping.routine_key) {
    const field =
      (mapping.field as HomeRowEditor extends { kind: "routine"; field: infer F } ? F : never) ||
      "enabled";
    return { kind: "routine", routineKey: mapping.routine_key, agentKey: null, field };
  }
  if (mapping.target === "user_profiles" && typeof mapping.field === "string" && mapping.field) {
    return { kind: "profile_field", field: mapping.field, questionKey: question.key };
  }
  return { kind: "question", questionKey: question.key };
}

function isHidden(question: QuestionPlanItem): boolean {
  const meta = question.metadata ?? {};
  return meta.hide_on_home === true;
}

export function buildHomeRows(
  plan: QuestionPlanItem[],
  preferences: Preference[],
  profile: Profile | null,
  routines: Routine[],
): HomeRow[] {
  return plan
    .filter((question) => !isHidden(question))
    .filter((question) => question.output_mapping?.target !== "agent_routines")
    .map((question) => {
      const value = valueForQuestion(question, preferences, profile, routines);
      const editor = editorFor(question);
      // Routine-backed rows only count as "filled" when actually enabled —
      // tapping an Off routine should reopen setup, not log progress.
      const routineOff = editor.kind === "routine" && (value === "Off" || value === "Not set");
      return {
        key: question.key,
        label: shortLabel(question),
        value,
        order: question.order_index,
        section: sectionFor(question),
        editor,
        hasValue: value !== "Not set" && !routineOff,
        progressKey: progressKeyFor(question.key),
      };
    })
    .sort((a, b) => a.order - b.order);
}
