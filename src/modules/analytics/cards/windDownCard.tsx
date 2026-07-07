import { memo } from "react";
import {
  WindDownAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type { AnalyticsCardEntry, AnalyticsCardProps } from "../agent-registry";

const SECTION_KEY = "wind_down";

const Render = memo(function WindDownCardRender({
  bundle,
  expandedSection,
  toggleSection,
}: AnalyticsCardProps) {
  if (!bundle) return null;
  return (
    <WindDownAnalyticsCard
      daily={bundle.wind_down_daily ?? []}
      trend={sectionTrend(bundle.results ?? [], SECTION_KEY)}
      insights={sectionInsights(bundle.insights ?? [], SECTION_KEY)}
      relationships={sectionRelationships(bundle.results ?? [], SECTION_KEY)}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0.14}
    />
  );
});

/** Built-in: no dedicated agent yet — promote when one ships. */
export const windDownAnalyticsCard: AnalyticsCardEntry = {
  id: "wind_down",
  agentKey: null,
  sectionKey: SECTION_KEY,
  order: 40,
  Render,
};