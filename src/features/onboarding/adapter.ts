import type { InputType, OnboardingQuestion, OnboardingOption, QuestionPlanItem } from "./types";
import { compileVisibility } from "./visibility";

function mapInputType(question: QuestionPlanItem): InputType {
  const format = String(question.metadata?.format ?? "");
  switch (question.response_type) {
    case "text":
      if (format === "time") return "time";
      if (format === "date") return "date";
      if (format === "long") return "long_text";
      return "text";
    case "long_text":
      return "long_text";
    case "boolean":
      return "toggle";
    case "single_choice":
      return "select";
    case "multi_choice":
      return "multi-select";
    case "number":
    case "scale":
      return "number";
    default:
      return "text";
  }
}

function mapOptions(question: QuestionPlanItem): OnboardingOption[] | undefined {
  if (!question.options.length) return undefined;
  return question.options.map((option) => ({
    value: option.value,
    label: option.label,
    tier: option.tier,
  }));
}

export function toRuntimeQuestions(planQuestions: QuestionPlanItem[]): OnboardingQuestion[] {
  return planQuestions.map((question) => {
    const runtime: OnboardingQuestion = {
      id: question.id,
      field: question.key,
      section: String(question.metadata?.section ?? "About you"),
      question: question.prompt,
      inputType: mapInputType(question),
      isRequired: question.required,
      orderIndex: question.order_index,
      outputMapping: question.output_mapping,
      responseType: question.response_type,
    };
    if (question.metadata?.subtitle) runtime.subtitle = String(question.metadata.subtitle);
    const options = mapOptions(question);
    if (options) runtime.options = options;
    const condition = compileVisibility(
      question.metadata?.visible_when ?? question.metadata?.conditional_logic,
    );
    if (condition) runtime.condition = condition;
    return runtime;
  });
}
