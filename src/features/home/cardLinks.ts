/**
 * Static map: onboarding setting question key → linked daily progress
 * question key. When a Home card has a value (the setting is configured),
 * tapping it opens the linked `prg_*` question for "log today" instead of
 * editing the setting again. Edit pencil still opens the setting editor.
 *
 * Mirrors the Foundation project's WakeSection / WorkSection pairing without
 * needing per-section React components.
 *
 * Entries are silently ignored at runtime if the linked progress question
 * does not exist in the active question plan, so this file is safe to keep
 * lightly aspirational.
 */
export const HOME_CARD_PROGRESS_LINKS: Record<string, string> = {
  onb_wake_up_time: "prg_wake_up_status",
  onb_work_start_time: "prg_arrived_work_on_time",
  onb_transport_mode: "prg_commute_status",
  onb_sleep_time: "prg_sleep_status",
  onb_wind_down_time: "prg_wind_down_on_time",
  onb_hydration_support_enabled: "prg_hydration_status",
  onb_nutrition_support_enabled: "prg_nutrition_status",
  onb_activity_support_enabled: "prg_activity_status",
};

export function progressKeyFor(onboardingKey: string): string | null {
  return HOME_CARD_PROGRESS_LINKS[onboardingKey] ?? null;
}
