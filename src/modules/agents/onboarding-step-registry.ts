import type { ComponentType } from "react";

/**
 * An "onboarding step" is an ordered slice of the onboarding flow that an
 * agent contributes. The onboarding route runs registered steps in
 * ascending `order`. Steps from disabled agents are skipped.
 *
 * Today's onboarding is hardcoded; this registry is the future-shape so
 * adding a step from a new agent is one line, not a flow refactor.
 */
export interface OnboardingStepEntry {
  /** Stable id; used as React key + persisted as "completed" marker. */
  id: string;
  /** Agent that owns this step. Skipped when this key is not enabled. */
  agentKey: string;
  /** Sort order; lower runs first. */
  order: number;
  /** Render function — receives `onDone` to advance the flow. */
  Render: ComponentType<{ onDone: () => void }>;
}

const registry = new Map<string, OnboardingStepEntry>();

export function registerOnboardingStep(entry: OnboardingStepEntry): void {
  registry.set(entry.id, entry);
}

export function unregisterOnboardingStep(id: string): void {
  registry.delete(id);
}

/** All registered steps, sorted by `order` then `id`. */
export function getOnboardingSteps(): OnboardingStepEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}