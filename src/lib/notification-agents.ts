// Notification agent registry (TanStack side).
// Keep IN SYNC with supabase/functions/_shared/notification-agents.ts.
//
// Single source of truth for per-agent "enable app notifications" toggles.
// Adding a new agent here = onboarding mirror writes a row for it + the
// AppNotificationsCard renders its toggle. Mirror it on the Deno side so
// the planner respects the toggle too.

export interface NotificationAgent {
  agent_key: string;
  short_key: string;
  pref_key: string;
  label: string;
  hint: string;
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

export const NOTIFICATION_AGENT_PREF_KEYS = NOTIFICATION_AGENTS.map(
  (a) => a.pref_key,
);