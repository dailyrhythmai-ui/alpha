// Shared title/body builder for support routine dispatch.
// Used by `routine-trigger` (direct, in-process). Single source of truth.

export const AGENT_LABELS: Record<string, string> = {
  support_agent: "Aria",
  wake_agent: "Wake-up",
  habit_agent: "Habits",
  wellbeing_agent: "Wellbeing",
  meditation_agent: "Meditation",
};

export function buildRoutineTitleBody(input: {
  agent_key: string;
  routine_key?: string | null;
  context: string | null;
  custom_text: string | null;
}): { title: string; body: string } {
  const title = AGENT_LABELS[input.agent_key] ?? "Daily Rhythm";
  if (input.custom_text && input.custom_text.trim().length > 0) {
    return { title, body: input.custom_text.trim() };
  }
  const ctx = (input.context ?? "").trim();
  if (ctx) return { title, body: ctx };
  return { title, body: "Time for your check-in." };
}