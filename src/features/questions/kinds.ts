import type { JsonValue, QuestionPlanItem } from "@/features/onboarding/types";

/**
 * Single source of truth for how a question maps to an input UI.
 * Edit this file to change rendering behaviour everywhere
 * (Onboarding + Home + Progress).
 *
 * Admin-readiness note: any value an admin can store in
 * `question_definitions.response_type` (or `metadata.format`) MUST resolve
 * to one of these canonical kinds via `resolveQuestionKind`. New aliases
 * should be added to `RESPONSE_TYPE_ALIASES` only — never branch in renderers.
 */
export type QuestionKind =
  | "toggle"
  | "single"
  | "multi"
  | "time"
  | "date"
  | "number"
  | "short_text"
  | "long_text"
  | "phone"
  | "postcode";

/** Tap-to-pick kinds auto-save the moment the user taps / commits. */
export const TAP_TO_PICK_KINDS: ReadonlySet<QuestionKind> = new Set([
  "toggle",
  "single",
  "multi",
  "time",
  "date",
]);

/** Kinds that REQUIRE an explicit Save button (typed input). */
export const TYPED_KINDS: ReadonlySet<QuestionKind> = new Set([
  "number",
  "short_text",
  "long_text",
  "phone",
  "postcode",
]);

/** Tap-to-pick kinds shown inline on the Progress page (no popup). */
export const PROGRESS_INLINE_KINDS: ReadonlySet<QuestionKind> = new Set([
  "toggle",
  "single",
  "multi",
]);

export function needsSaveButton(kind: QuestionKind): boolean {
  return TYPED_KINDS.has(kind);
}

/* ------------------------------------------------------------------ */
/*  Alias resolution — the contract for admin-defined questions        */
/* ------------------------------------------------------------------ */

function normalise(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[-_\s]/g, "");
}

/**
 * Map every supported `response_type` (and admin-friendly aliases) onto a
 * canonical `QuestionKind`. Keys are stored normalised — case-insensitive,
 * `_`/`-`/whitespace-stripped — so `"Multi-Select"`, `"multi_select"` and
 * `"multiselect"` all resolve identically.
 */
const RESPONSE_TYPE_ALIASES: Record<string, QuestionKind> = {
  // toggle
  toggle: "toggle",
  boolean: "toggle",
  bool: "toggle",
  yesno: "toggle",
  yn: "toggle",
  // single
  single: "single",
  singleselect: "single",
  singlechoice: "single",
  select: "single",
  radio: "single",
  choice: "single",
  dropdown: "single",
  // multi
  multi: "multi",
  multiselect: "multi",
  multichoice: "multi",
  checkbox: "multi",
  checkboxes: "multi",
  tags: "multi",
  // time / date
  time: "time",
  timeofday: "time",
  date: "date",
  datetime: "date",
  // number
  number: "number",
  integer: "number",
  int: "number",
  scale: "number",
  rating: "number",
  // short text
  text: "short_text",
  shorttext: "short_text",
  string: "short_text",
  // long text
  longtext: "long_text",
  textarea: "long_text",
  paragraph: "long_text",
  // phone / postcode
  phone: "phone",
  tel: "phone",
  phonenumber: "phone",
  postcode: "postcode",
  zip: "postcode",
  zipcode: "postcode",
};

/** `metadata.format` overrides the base type (text-derived inputs). */
const FORMAT_ALIASES: Record<string, QuestionKind> = {
  time: "time",
  date: "date",
  phone: "phone",
  tel: "phone",
  postcode: "postcode",
  zip: "postcode",
  long: "long_text",
  longtext: "long_text",
  textarea: "long_text",
  paragraph: "long_text",
  number: "number",
  integer: "number",
};

export function resolveQuestionKind(
  question: Pick<QuestionPlanItem, "response_type" | "metadata">,
): QuestionKind {
  const fmt = normalise(question.metadata?.format as string | undefined);
  if (fmt && FORMAT_ALIASES[fmt]) return FORMAT_ALIASES[fmt];

  const rt = normalise(question.response_type);
  if (rt && RESPONSE_TYPE_ALIASES[rt]) return RESPONSE_TYPE_ALIASES[rt];

  // Unknown admin type → fall back to short text so the UI never breaks.
  if (import.meta.env?.DEV && question.response_type) {
    console.warn(
      `[questions] Unmapped response_type "${question.response_type}", falling back to short_text. Add an alias to kinds.ts.`,
    );
  }
  return "short_text";
}

/** Format a stored value for the card hint preview. */
export function formatValuePreview(
  kind: QuestionKind,
  value: JsonValue,
  options: { value: string; label: string }[] = [],
): string {
  if (value == null || value === "") return "Tap to set";
  if (kind === "toggle") return value === true || value === "true" ? "Yes" : "No";
  if (kind === "single") {
    const match = options.find((o) => o.value === String(value));
    return match?.label ?? String(value);
  }
  if (kind === "multi" && Array.isArray(value)) {
    if (value.length === 0) return "Tap to set";
    const labels = value.map((v) => options.find((o) => o.value === String(v))?.label ?? String(v));
    return labels.join(", ");
  }
  if (kind === "long_text" && typeof value === "string") {
    return value.length > 40 ? `${value.slice(0, 40)}…` : value;
  }
  return String(value);
}
