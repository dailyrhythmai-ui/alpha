/**
 * Routine adapter — bridge between routine columns and the unified question
 * pipeline.
 */
import type { JsonValue, Routine } from "@/features/onboarding";
import type { QuestionKind } from "@/features/questions";

export type RoutineField = "enabled" | "time" | "delivery" | "channel" | "support" | "custom_text";

const DEFAULT_CHANNEL_OPTIONS = [
  { value: "in_app", label: "In-app" },
  { value: "voice", label: "Voice call" },
  { value: "sms", label: "SMS" },
  { value: "email", label: "Email" },
];

export function routineFieldToQuestion(
  field: RoutineField,
  options: { value: string; label: string }[] = [],
): { kind: QuestionKind; options: { value: string; label: string }[] } {
  if (field === "enabled") return { kind: "toggle", options: [] };
  if (field === "time") return { kind: "time", options: [] };
  if (field === "delivery" || field === "channel") {
    return { kind: "single", options: options.length ? options : DEFAULT_CHANNEL_OPTIONS };
  }
  // support / custom_text
  return options.length ? { kind: "single", options } : { kind: "long_text", options: [] };
}

export function routineDraftToPatch(
  field: RoutineField,
  draft: JsonValue,
  current: Pick<Routine, "enabled" | "scheduled_time" | "channel" | "custom_text"> | null,
): Pick<Routine, "enabled" | "scheduled_time" | "channel" | "custom_text"> {
  const base = {
    enabled: current?.enabled ?? true,
    scheduled_time: current?.scheduled_time ?? null,
    channel: current?.channel ?? "in_app",
    custom_text: current?.custom_text ?? null,
  };
  if (field === "enabled") base.enabled = !!draft;
  else if (field === "time")
    base.scheduled_time = typeof draft === "string" && draft ? `${draft}:00`.slice(0, 8) : null;
  else if (field === "delivery" || field === "channel")
    base.channel = typeof draft === "string" && draft ? draft : "in_app";
  else base.custom_text = typeof draft === "string" ? draft : null;
  return base;
}
