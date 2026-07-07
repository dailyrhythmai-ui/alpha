/**
 * Meditation agent — pillar registration.
 *
 * The MeditationHomeCard is mounted directly by `EveningSection` for
 * legacy layout reasons. On /progress we own the 4 `prg_meditation_*`
 * questions via the progress-card registry so they're hidden from the
 * generic Q&A panel; the route renders MeditationProgressCard as a
 * standalone block between Wind Down and Sleep.
 *
 * Analytics card is registered via `src/modules/analytics/registerCards.ts`.
 */
import { registerProgressCard } from "@/modules/agents/progress-card-registry";
import { MeditationProgressCard } from "./components/MeditationProgressCard";

export function registerMeditationPillar(): void {
  registerProgressCard({
    id: "meditation-progress",
    agentKey: "meditation_agent",
    order: 20,
    ownsQuestion: (q) => q.key.startsWith("prg_meditation_"),
    Render: (props) => <MeditationProgressCard {...props} />,
  });
}