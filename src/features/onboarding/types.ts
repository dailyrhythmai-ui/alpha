/**
 * Onboarding feature types.
 *
 * Shared question/answer primitives now live in `@/shared/types/questions`
 * so that other feature modules (progress, analytics, ...) do not need to
 * import from this module at build time. They are re-exported here for
 * backwards compatibility with onboarding-internal code.
 */

import type {
  JsonValue,
  InputType,
  QuestionOption,
  OutputTarget,
  OutputMapping,
  QuestionPlanItem,
  SurfaceQuestion,
} from "@/shared/types/questions";

export type { JsonValue, InputType, QuestionOption, OutputTarget, OutputMapping, QuestionPlanItem };

// Onboarding historically called these `OnboardingOption` and
// `OnboardingQuestion`. Keep the aliases so existing onboarding code keeps
// compiling while the underlying type is shared.
export type OnboardingOption = QuestionOption;
export type OnboardingQuestion = SurfaceQuestion;

export type OnboardingMode = "voice" | "manual";
export type OnboardingPhase = "mode_select" | "voice" | "questions" | "summary" | "saving";

export interface Profile {
  email: string | null;
  first_name: string | null;
  phone_number: string | null;
  home_postcode: string | null;
  home_location: string | null;
  work_postcode: string | null;
  work_location: string | null;
  timezone: string | null;
  locale: string | null;
  onboarding_completed: boolean;
  onboarding_completed_at: string | null;
}

export interface Preference {
  question_key: string;
  question_order: number;
  section: string;
  question_text: string;
  answer: JsonValue;
  source: string;
  response_type: string;
  output_field: string | null;
  output_target: string | null;
  category: string | null;
  routine_key: string | null;
}

export interface Routine {
  routine_key: string;
  agent_key: string | null;
  enabled: boolean;
  scheduled_time: string | null;
  channel: string;
  context: string | null;
  custom_text: string | null;
}
