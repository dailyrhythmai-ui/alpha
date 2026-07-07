/**
 * Shared question/answer primitives used by multiple feature modules
 * (onboarding, progress, analytics, etc.).
 *
 * These types intentionally live outside any feature module so that, for
 * example, the Progress feature can be enabled/disabled independently of
 * the Onboarding feature without creating a build-time dependency between
 * them. Onboarding is still a global gate at the routing layer, but at the
 * code level no feature module should reach into another feature module
 * just to borrow a type.
 */

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue | undefined };

export type InputType =
  | "text"
  | "long_text"
  | "time"
  | "date"
  | "toggle"
  | "select"
  | "multi-select"
  | "number"
  | "phone";

export interface QuestionOption {
  value: string;
  label: string;
  tier?: string;
}

export type OutputTarget =
  | "user_profiles"
  | "user_preferences"
  | "agent_routines"
  | "progress_logs";

export interface OutputMapping {
  target?: OutputTarget | string;
  field?: string;
  category?: string;
  routine_key?: string;
  agent_key?: string;
  surface_key?: string;
}

export interface QuestionPlanItem {
  id: string;
  key: string;
  prompt: string;
  response_type: string;
  required: boolean;
  order_index: number;
  metadata: { [key: string]: JsonValue | undefined };
  output_mapping: OutputMapping;
  options: QuestionOption[];
}

export interface SurfaceQuestion {
  id: string;
  field: string;
  section: string;
  question: string;
  subtitle?: string;
  inputType: InputType;
  options?: QuestionOption[];
  condition?: (answers: Record<string, unknown>) => boolean;
  isRequired?: boolean;
  orderIndex: number;
  outputMapping: OutputMapping;
  responseType: string;
}
