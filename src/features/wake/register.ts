/**
 * Wake agent — pillar registration.
 *
 * WakeUpHomeCard mounts inside `WakeSection` because the section's grid
 * also holds the wake-up time foundation row + locked promo tiles.
 * Keeping the legacy section layout intact for this pass; registration
 * lives here so the agent is discoverable from `registerAll.ts` and the
 * lint rule treats it as a known pillar.
 *
 * Analytics card is registered via `src/modules/analytics/registerCards.ts`.
 */
export function registerWakePillar(): void {
  // Intentional no-op for now. See file header.
}