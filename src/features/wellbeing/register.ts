/**
 * Wellbeing agent — pillar registration.
 *
 * Wellbeing's many cards (Body, Hydration, Nutrition, Activity, Mood,
 * WellbeingHomeCard) currently mount inside `WellbeingSection` because
 * they share a custom grid + the BodyMetricsSheet. Moving them behind
 * the registry would require rebuilding the section grid — out of scope
 * for this pass.
 *
 * The registration is still recorded here so the agent is discoverable
 * from `registerAll.ts` and shows up as a known pillar to the lint rule.
 *
 * Analytics card is registered via `src/modules/analytics/registerCards.ts`.
 */
export function registerWellbeingPillar(): void {
  // Intentional no-op for now. See file header.
}