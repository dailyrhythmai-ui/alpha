import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";

export type ProgressPlanItem = QuestionPlanItem;

export interface ProgressEntry {
  question_key: string;
  value: JsonValue;
}

export interface ProgressLogRow {
  id: string;
  log_date: string;
  question_key: string;
  question_set_key: string;
  question_prompt_snapshot: string;
  response_type: string;
  answer: JsonValue;
  source: string;
  section: string | null;
  field: string | null;
  metadata: JsonValue;
  created_at: string;
  updated_at: string;
}
