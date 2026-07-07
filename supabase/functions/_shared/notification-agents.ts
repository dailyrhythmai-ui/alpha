// Notification agent registry (Deno side).
// Keep IN SYNC with src/lib/notification-agents.ts.
//
// Single source of truth for per-agent "enable app notifications" toggles.
// Adding a new agent here = planner respects its toggle + onboarding mirror
// writes a row for it + the AppNotificationsCard renders its toggle.

export interface NotificationAgent {
  /** Matches `notification_rules.agent_key` (e.g. "wellbeing_agent"). */
  agent_key: string;
  /** Suffix used in the user_preferences key. */
  short_key: string;
  /** Full user_preferences.question_key. */
  pref_key: string;
  /** Display label in the Smart notifications UI. */
  label: string;
  /** Hint shown under the toggle. */
  hint: string;
  /** Default when no row exists in user_preferences yet. */
  default_enabled: boolean;
}

export const NOTIFICATION_AGENTS: NotificationAgent[] = [
  {
    agent_key: "wellbeing_agent",
    short_key: "wellbeing",
    pref_key: "app_notifications_enabled_wellbeing",
    label: "Wellbeing",
    hint: "Hydration, food, movement, mood",
    default_enabled: true,
  },
  {
    agent_key: "habit_agent",
    short_key: "habit",
    pref_key: "app_notifications_enabled_habit",
    label: "Habit",
    hint: "Reminders for the habit you're building",
    default_enabled: true,
  },
];

const BY_AGENT_KEY = new Map(NOTIFICATION_AGENTS.map((a) => [a.agent_key, a]));

/** Returns the pref_key for a rule's agent_key, or null if unregistered. */
export function prefKeyForAgent(agent_key: string): string | null {
  return BY_AGENT_KEY.get(agent_key)?.pref_key ?? null;
}

/** Default-enabled flag for a registered agent. Unknown agents default to true. */
export function defaultEnabledForAgent(agent_key: string): boolean {
  return BY_AGENT_KEY.get(agent_key)?.default_enabled ?? true;
}