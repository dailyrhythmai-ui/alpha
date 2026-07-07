/**
 * Onboarding agent — agent registration.
 *
 * The onboarding flow currently mounts via `routes/onboarding.tsx` and
 * the onboarding state machine. Registration here exists so Onboarding
 * appears in the unified `registerAll.ts` inventory; when individual
 * steps migrate to `registerOnboardingStep`, only this file and the
 * onboarding route change.
 */
export function registerOnboardingAgent(): void {
  // Intentional no-op for now. See file header.
}