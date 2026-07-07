/**
 * Public API for the `wellbeing` feature — second agent on the shared
 * support/agent spine. Mirrors `src/features/support/index.ts`.
 *
 * Owns:
 *  - The wellbeing daily metrics module (BMR / TDEE / wellness score).
 *  - The `wellbeing_agent` runtime tool surface.
 *  - The wellbeing knowledge source declaration.
 *
 * Does NOT own:
 *  - The agent spine tables (those live under `support_*`, shared by every
 *    domain agent via `agent_key`).
 *  - Server logic. That lives in `src/server/features/wellbeing/*`.
 */
export { useWellbeingAgentTools } from "./agent/useWellbeingAgentTools";
export {
  calcBMI,
  calcBMR_MifflinStJeor,
  calcTDEE,
  calcWellnessScore,
  DEFAULT_WATER_GLASSES,
  GLASS_ML,
  WELLBEING_FORMULA_VERSION,
  type ActivityLevel,
  type Mood,
  type WellbeingInputs,
  type WellbeingMetrics,
  type WellbeingProfile,
  type WellbeingRing,
  type WellbeingToday,
} from "./metrics";
export { WELLBEING_KNOWLEDGE } from "./knowledge";
export { WellbeingHomeCard } from "./components/WellbeingHomeCard";
export { HydrationCard } from "./components/HydrationCard";
export { NutritionCard } from "./components/NutritionCard";
export { ActivityCard } from "./components/ActivityCard";
export { MoodNowCard } from "./components/MoodNowCard";
export { ReflectionTimeline } from "./components/ReflectionTimeline";
export {
  deriveWindowTrend,
  type WellnessBreakdown,
  type WellnessWindowDay,
  type WellnessWindowResponse,
  type WellnessWindowTrend,
} from "./window";
