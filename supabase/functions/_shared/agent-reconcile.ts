/**
 * Per-agent reconciliation spec for the ElevenLabs post-call webhook.
 *
 * Each entry tells the reconciler:
 *   - `coverageTools`: if ANY of these tool_keys exist in
 *     `agent_tool_calls` for the conversation, the live path already
 *     handled the writes — skip the Lovable AI extraction entirely.
 *   - `progressKeys` / `preferenceKeys`: whitelist the extractor can
 *     write. Empty array = don't run that branch for this agent.
 *
 * Add a new agent by adding one entry here. No webhook code changes.
 */

const ARIA_PROGRESS_KEYS = [
  "prg_water_glasses",
  "prg_water_text",
  "prg_meals_count",
  "prg_meal_text",
  "prg_movement_minutes",
  "prg_activity_text",
  "prg_mood_status",
  "prg_mood_tags",
  "prg_sleep_status",
  "prg_sleep_actual",
  "prg_wake_up_status",
  "prg_wake_up_actual",
  "prg_wind_down_actual",
  "prg_reflection_summary",
];

const ARIA_PREFERENCE_KEYS = [
  "onb_wake_up_time",
  "onb_wind_down_time",
  "onb_sleep_time",
];

export type AgentReconcileSpec = {
  coverageTools: string[];
  progressKeys: string[];
  preferenceKeys: string[];
};

export const AGENT_RECONCILE: Record<string, AgentReconcileSpec> = {
  main_agent: {
    coverageTools: ["write_progress_logs"],
    progressKeys: ARIA_PROGRESS_KEYS,
    preferenceKeys: ARIA_PREFERENCE_KEYS,
  },
  // Support walks the user through Aria's surface, so it uses the same
  // key set. Reconciliation never skips for support_agent today because
  // free-form reflection/custom answers can't be inferred from the
  // writer call alone — we always re-run the extractor for safety.
  support_agent: {
    coverageTools: [],
    progressKeys: ARIA_PROGRESS_KEYS,
    preferenceKeys: ARIA_PREFERENCE_KEYS,
  },
  wake_up_agent: {
    coverageTools: ["write_progress_logs"],
    progressKeys: [
      "prg_wake_up_status",
      "prg_wake_up_actual",
      "prg_daily_brief_useful",
      "prg_sleep_actual",
    ],
    // Dawn can change the planned wake time and the brief type during a
    // voice/in-app conversation; the post-call extractor persists them.
    preferenceKeys: ["onb_wake_up_time", "onb_wake_brief_type"],
  },
  meditation_agent: {
    coverageTools: ["write_progress_logs"],
    progressKeys: [
      "prg_sleep_status",
      "prg_sleep_actual",
      "prg_wind_down_actual",
      "prg_wind_down_on_time",
      // Meditation session keys — per-entry, multiple per day OK.
      "prg_meditation_minutes",
      "prg_meditation_technique",
      "prg_meditation_mood_before",
      "prg_meditation_mood_after",
    ],
    preferenceKeys: [],
  },
  habit_agent: {
    coverageTools: ["write_progress_logs"],
    // Habit completion lives in `progress_logs.prg_habit_completion`.
    // Habit setup (locked habit + timestamp + enabled flag) lives in
    // `user_preferences` under `onb_habit_*` and is written via the
    // standard `write_user_preferences` path.
    progressKeys: ["prg_habit_completion"],
    preferenceKeys: ["onb_habit_text", "onb_habit_locked_at", "onb_habit_enabled"],
  },
  wellbeing_agent: {
    // Ellen now writes through the unified `write_progress_logs` path
    // (entry-bag keys routed server-side to writeWellbeingEntry).
    // Legacy tools remain for backwards compatibility.
    coverageTools: [
      "write_progress_logs",
      "write_wellbeing_answers",
      "log_water_entry",
      "log_food_entry",
      "log_activity_entry",
      "log_mood_checkin",
    ],
    progressKeys: [
      "prg_water_glasses",
      "prg_meal_kcal",
      "prg_activity_kcal",
      "prg_mood_status",
    ],
    preferenceKeys: [],
  },
};

export function getReconcileSpec(agentKey: string): AgentReconcileSpec {
  return (
    AGENT_RECONCILE[agentKey] ?? {
      coverageTools: [],
      progressKeys: [],
      preferenceKeys: [],
    }
  );
}
