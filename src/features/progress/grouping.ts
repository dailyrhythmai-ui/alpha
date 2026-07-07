import type { QuestionPlanItem } from "@/shared/types/questions";

export interface ProgressSection {
  section: string;
  questions: QuestionPlanItem[];
}

/**
 * Group an ordered list of question plan items by `metadata.section`,
 * preserving the order in which sections first appear.
 *
 * Pure data shaping — no hardcoded section names or keys, so any future
 * organisation-level edits to questions/sections are reflected automatically.
 */
export function groupQuestionsBySection(questions: QuestionPlanItem[]): ProgressSection[] {
  const order: string[] = [];
  const map = new Map<string, QuestionPlanItem[]>();
  for (const q of questions) {
    const section = typeof q.metadata.section === "string" ? q.metadata.section : "Other";
    if (!map.has(section)) {
      map.set(section, []);
      order.push(section);
    }
    map.get(section)!.push(q);
  }
  return order.map((section) => ({ section, questions: map.get(section)! }));
}
