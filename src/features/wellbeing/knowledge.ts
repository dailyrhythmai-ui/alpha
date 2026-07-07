/**
 * Hardcoded knowledge source for the Wellbeing agent (v1).
 *
 * Used for tooltips, agent explainer text, and orb voice answers — never
 * for calculations. Numbers are framed as general public-health guidance,
 * NOT attributed to NHS PAL multipliers (those are not an NHS standard).
 *
 * Future agents (Meditation, Sleep) will swap this for `kind: 'rag'` or
 * `kind: 'http'` adapters declared in `agent_knowledge_sources`.
 */
export const WELLBEING_KNOWLEDGE = {
  formula_set: "mifflin_st_jeor_v1",
  /** Generic Physical Activity Level — standard, not NHS-attributed. */
  pal_multipliers: {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very: 1.725,
    extra: 1.9,
  },
  /** Reference intake — public-health context, individual needs vary. */
  reference_intake_kcal: { female: 2000, male: 2500 },
  hydration_glasses_default: 8,
  glass_ml: 250,
  activity_minutes_per_week: 150,
  links: [
    {
      label: "NHS, Eatwell Guide",
      url: "https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/the-eatwell-guide/",
    },
    {
      label: "NHS, Water, drinks and your health",
      url: "https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/",
    },
    {
      label: "NHS, Physical activity guidelines for adults",
      url: "https://www.nhs.uk/live-well/exercise/exercise-guidelines/physical-activity-guidelines-for-adults-aged-19-to-64/",
    },
  ],
  disclaimer:
    "General guidance only, not medical advice. Targets are estimates; individual needs vary.",
} as const;
