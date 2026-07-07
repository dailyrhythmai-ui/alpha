import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";

/** Shared props every analytics section receives from the route shell. */
export interface AnalyticsSectionProps {
  rangeDays: number;
  expandedSection: string | null;
  toggleSection: (section: string) => void;
}

/** A single renderable section within an engine. */
export interface AnalyticsSection {
  id: string;
  order: number;
  component: ComponentType<AnalyticsSectionProps>;
  requiredTier?: TierId;
}

/** One analytics engine (e.g. archie today, future kai/nova, …). */
export interface AnalyticsEngine {
  id: string;
  label: string;
  enabled: boolean;
  order: number;
  sections: AnalyticsSection[];
}

import { ArchieCoreSection } from "./sections/ArchieCoreSection";
import { ArchieInsightsSection } from "./sections/ArchieInsightsSection";
import { ArchieTalkSection } from "./sections/ArchieTalkSection";

const engineRegistry: Record<string, AnalyticsEngine> = {
  archie: {
    id: "archie",
    label: "archie",
    enabled: true,
    order: 1,
    sections: [
      { id: "archie-core", order: 1, component: ArchieCoreSection },
      { id: "archie-insights", order: 2, component: ArchieInsightsSection, requiredTier: "plus" },
      { id: "archie-talk", order: 3, component: ArchieTalkSection, requiredTier: "plus" },
    ],
  },
};

/** Returns all enabled engines, sorted. */
export function getActiveEngines(): AnalyticsEngine[] {
  return Object.values(engineRegistry)
    .filter((e) => e.enabled)
    .sort((a, b) => a.order - b.order);
}

/** Register or replace an engine at runtime (plugins / testing). */
export function registerEngine(engine: AnalyticsEngine) {
  engineRegistry[engine.id] = engine;
}

/** Remove an engine by id. */
export function unregisterEngine(id: string) {
  delete engineRegistry[id];
}
