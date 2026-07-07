import type { Preference, JsonValue, QuestionPlanItem } from "@/features/onboarding";

export type EditablePreference = {
  question_key: string;
  question_order: number;
  section: string;
  section_order: number;
  question_text: string;
  answer: JsonValue;
  response_type: string;
  output_field: string | null;
  output_target: string | null;
  category: string | null;
  routine_key: string | null;
  options: { value: string; label: string }[];
  metadata: QuestionPlanItem["metadata"];
};

const DEFAULT_SECTION_ORDER = 999;

function readSectionOrder(metadata: QuestionPlanItem["metadata"]): number {
  const raw = (metadata as Record<string, unknown>)?.section_order;
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) ? n : DEFAULT_SECTION_ORDER;
}

export function buildEditablePreferences(
  plan: QuestionPlanItem[],
  preferences: Preference[],
): EditablePreference[] {
  const saved = new Map(preferences.map((preference) => [preference.question_key, preference]));
  return plan
    .filter(
      (question) =>
        question.output_mapping.target !== "user_profiles" &&
        question.output_mapping.target !== "agent_routines",
    )
    .map((question) => {
      const preference = saved.get(question.key);
      const section = String(question.metadata.section ?? preference?.section ?? "About you");
      return {
        question_key: question.key,
        question_order: question.order_index,
        section,
        section_order: readSectionOrder(question.metadata),
        question_text: question.prompt,
        answer: preference?.answer ?? null,
        response_type: question.response_type,
        output_field: question.output_mapping.field ?? preference?.output_field ?? null,
        output_target: question.output_mapping.target ?? preference?.output_target ?? null,
        category: question.output_mapping.category ?? preference?.category ?? null,
        routine_key: question.output_mapping.routine_key ?? preference?.routine_key ?? null,
        options: question.options,
        metadata: question.metadata,
      };
    })
    .sort((a, b) => a.question_order - b.question_order);
}

export function groupedPreferences(items: EditablePreference[]) {
  const grouped = new Map<string, EditablePreference[]>();
  const minOrder = new Map<string, number>();
  for (const item of items) {
    grouped.set(item.section, [...(grouped.get(item.section) ?? []), item]);
    const current = minOrder.get(item.section);
    if (current === undefined || item.section_order < current)
      minOrder.set(item.section, item.section_order);
  }
  return [...grouped.entries()].sort(([a], [b]) => {
    const ao = minOrder.get(a) ?? DEFAULT_SECTION_ORDER;
    const bo = minOrder.get(b) ?? DEFAULT_SECTION_ORDER;
    if (ao !== bo) return ao - bo;
    return a.localeCompare(b);
  });
}
