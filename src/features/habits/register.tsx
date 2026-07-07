/**
 * Habit agent — pillar registration.
 *
 * Habit is the reference implementation for the pillar-card registry. It
 * owns a Home card, a Progress card, and an Analytics card. All three are
 * wired through the agent registries here so adding a future pillar agent
 * follows the same one-file shape.
 *
 * Analytics card is already registered via the separate analytics-card
 * registry (`src/modules/analytics/registerCards.ts`) — kept there to
 * avoid disturbing the working analytics pipeline.
 */
import { registerHomeCard } from "@/modules/agents/home-card-registry";
import { registerProgressCard } from "@/modules/agents/progress-card-registry";
import { HabitHomeCard } from "./components/HabitHomeCard";
import { HabitProgressCard } from "./components/HabitProgressCard";

export function registerHabitsPillar(): void {
  registerHomeCard({
    id: "habit-home",
    agentKey: "habit_agent",
    slot: "morning",
    order: 20,
    Render: () => <HabitHomeCard />,
  });

  registerProgressCard({
    id: "habit-progress",
    agentKey: "habit_agent",
    order: 10,
    // Habit questions are tagged with `metadata.context === "habit"` —
    // the rich HabitProgressCard renders them, so the generic Q&A panel
    // hides them via this predicate.
    ownsQuestion: (q) => q.metadata?.context === "habit",
    Render: () => <HabitProgressCard />,
  });
}