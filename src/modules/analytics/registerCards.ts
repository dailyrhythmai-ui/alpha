/**
 * Side-effect registration of all analytics pillar cards. Importing this
 * module once (from the page) wires every card into the registry.
 *
 * To add a new agent's card: create
 * `src/features/<agent>/analytics/card.tsx` exporting an
 * `AnalyticsCardEntry`, then add ONE line here.
 */
import { registerAnalyticsCard } from "./agent-registry";
import { wakeAnalyticsCard } from "@/features/wake/analytics/card";
import { habitAnalyticsCard } from "@/features/habits/analytics/card";
import { wellbeingAnalyticsCard } from "@/features/wellbeing/analytics/card";
import { wellbeingScoreAnalyticsCard } from "@/features/wellbeing/analytics/scoreCard";
import { meditationAnalyticsCard } from "@/features/meditation/analytics/card";
import { workAnalyticsCard } from "./cards/workCard";
import { windDownAnalyticsCard } from "./cards/windDownCard";
import { sleepAnalyticsCard } from "./cards/sleepCard";
import { reflectionAnalyticsCard } from "./cards/reflectionCard";

let registered = false;

/** Idempotent: safe to call repeatedly (HMR, multiple route mounts). */
export function ensureAnalyticsCardsRegistered(): void {
  if (registered) return;
  registered = true;
  registerAnalyticsCard(wakeAnalyticsCard);
  registerAnalyticsCard(habitAnalyticsCard);
  registerAnalyticsCard(workAnalyticsCard);
  registerAnalyticsCard(wellbeingScoreAnalyticsCard);
  registerAnalyticsCard(wellbeingAnalyticsCard);
  registerAnalyticsCard(meditationAnalyticsCard);
  registerAnalyticsCard(windDownAnalyticsCard);
  registerAnalyticsCard(sleepAnalyticsCard);
  registerAnalyticsCard(reflectionAnalyticsCard);
}