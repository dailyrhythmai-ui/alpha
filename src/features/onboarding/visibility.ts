interface Rule {
  field: string;
  op: string;
  value?: unknown;
}
interface GroupCondition {
  all: Rule[];
}

function evalRule(rule: Rule, answers: Record<string, unknown>): boolean {
  const a = answers[rule.field];
  if (rule.op === "eq" || rule.op === "equals") return a === rule.value;
  if (rule.op === "neq") return a !== rule.value;
  if (rule.op === "in") return Array.isArray(rule.value) && (rule.value as unknown[]).includes(a);
  if (rule.op === "not_in")
    return Array.isArray(rule.value) && !(rule.value as unknown[]).includes(a);
  if (rule.op === "truthy") return !!a;
  if (rule.op === "falsy") return !a;
  return false;
}

export function compileVisibility(
  raw: unknown,
): ((answers: Record<string, unknown>) => boolean) | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== "object") return () => false;
  if (Array.isArray((raw as GroupCondition).all)) {
    return (answers) => (raw as GroupCondition).all.every((rule) => evalRule(rule, answers));
  }
  const flat = raw as Rule;
  if (typeof flat.field === "string" && typeof flat.op === "string") {
    return (answers) => evalRule(flat, answers);
  }
  return () => false;
}

export function isVisibleQuestion(
  question: { condition?: (answers: Record<string, unknown>) => boolean },
  answers: Record<string, unknown>,
) {
  return !question.condition || question.condition(answers);
}
