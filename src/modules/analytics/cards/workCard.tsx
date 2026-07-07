import { memo } from "react";
import {
  WorkAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type { AnalyticsCardEntry, AnalyticsCardProps } from "../agent-registry";

const SECTION_KEY = "work";

const Render = memo(function WorkCardRender({
  bundle,
  expandedSection,
  toggleSection,
}: AnalyticsCardProps) {
  if (!bundle) return null;
  return (
    <WorkAnalyticsCard
      daily={bundle.work_daily ?? []}
      trend={sectionTrend(bundle.results ?? [], SECTION_KEY)}
      insights={sectionInsights(bundle.insights ?? [], SECTION_KEY)}
      relationships={sectionRelationships(bundle.results ?? [], SECTION_KEY)}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0.04}
    />
  );
});

/** Built-in: no dedicated agent yet — promote when one ships. */
export const workAnalyticsCard: AnalyticsCardEntry = {
  id: "work",
  agentKey: null,
  sectionKey: SECTION_KEY,
  order: 20,
  Render,
};