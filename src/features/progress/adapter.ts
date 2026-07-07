import type { InputType, SurfaceQuestion } from "@/shared/types/questions";
import type { ProgressPlanItem } from "./types";

const RESPONSE_TYPE_TO_INPUT: Record<string, InputType> = {
  text: "text",
  long_text: "long_text",
  time: "time",
  date: "date",
  toggle: "toggle",
  boolean: "toggle",
  select: "select",
  single_select: "select",
  multi_select: "multi-select",
  "multi-select": "multi-select",
  number: "number",
};

function toInputType(responseType: string): InputType {
  return RESPONSE_TYPE_TO_INPUT[responseType] ?? "text";
}

/**
 * Convert a generic question plan (loaded via loadQuestionPlanBySurface)
 * into the SurfaceQuestion shape so Progress can reuse the canonical
 * QuestionField renderer without modification.
 */
export function progressPlanToSteps(plan: ProgressPlanItem[]): SurfaceQuestion[] {
  return plan.map((q) => ({
    id: q.id,
    field: q.output_mapping.field ?? q.key,
    section: typeof q.metadata.section === "string" ? q.metadata.section : "Progress",
    question: q.prompt,
    subtitle: typeof q.metadata.subtitle === "string" ? (q.metadata.subtitle as string) : undefined,
    inputType: toInputType(q.response_type),
    options: q.options?.length ? q.options : undefined,
    isRequired: q.required,
    orderIndex: q.order_index,
    outputMapping: q.output_mapping,
    responseType: q.response_type,
  }));
}
