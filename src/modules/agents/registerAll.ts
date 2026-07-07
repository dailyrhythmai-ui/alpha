/**
 * Side-effect registration of every agent's surface contributions. This
 * file is the literal inventory of the app's agents.
 *
 * The codebase makes no distinction between "spine" and "pillar" agents.
 * Every agent has the same folder shape (`src/features/<agent>/`) and
 * the same single registration entry point (`register<Name>Agent()`).
 * What varies between agents is which surfaces their `register.tsx`
 * declares — Home card, Progress card, Analytics card, Global mount,
 * Settings panel, Onboarding step. Any subset is valid; empty is valid
 * (registration still records the agent in the inventory).
 *
 * Adding a new agent:
 *   1. Create `src/features/<agent>/register.ts(x)` exporting
 *      `register<Name>Agent()` that calls the appropriate
 *      `register{Home|Progress|Analytics|GlobalMount|SettingsPanel|OnboardingStep}`
 *      helpers for each surface the agent contributes.
 *   2. Add ONE line below.
 *   3. Insert the agent's DB row (in `agents`) with `is_active = true`.
 *
 * Analytics cards still register via the older analytics-card registry
 * (`src/modules/analytics/registerCards.ts`) to avoid churn in the
 * working analytics pipeline. They count as a surface of the agent.
 */
import { registerHabitsPillar } from "@/features/habits/register";
import { registerWellbeingPillar } from "@/features/wellbeing/register";
import { registerMeditationPillar } from "@/features/meditation/register";
import { registerWakePillar } from "@/features/wake/register";
import { registerSupportAgent } from "@/features/support/register";
import { registerFeedbackAgent } from "@/features/feedback/register";
import { registerAriaAgent } from "@/features/agents/aria/register";
import { registerOnboardingAgent } from "@/features/onboarding/register";
import { registerRoxyAgent } from "@/features/roxy/register";

let registered = false;

/** Idempotent: safe to call repeatedly (HMR, multiple route mounts). */
export function ensureAgentsRegistered(): void {
  if (registered) return;
  registered = true;

  // Voice / global
  registerAriaAgent();

  // Flow-shaped agents
  registerOnboardingAgent();

  // Card-contributing agents
  registerHabitsPillar();
  registerWellbeingPillar();
  registerMeditationPillar();
  registerWakePillar();
  registerSupportAgent();

  // Settings-only agents
  registerFeedbackAgent();
  registerRoxyAgent();
}

/**
 * Back-compat alias. The previous name implied a "pillar" subset; in the
 * unified model every agent registers through the same path. Existing
 * call sites can keep calling this until they're updated.
 */
export const ensurePillarAgentsRegistered = ensureAgentsRegistered;
