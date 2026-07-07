import { memo } from "react";
import {
  ReflectionAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type { AnalyticsCardEntry, AnalyticsCardProps } from "../agent-registry";

const SECTION_KEY = "reflection";

const Render = memo(function ReflectionCardRender({
  bundle,
  rangeDays,
  expandedSection,
  toggleSection,
}: AnalyticsCardProps) {
  if (!bundle) return null;
  return (
    <ReflectionAnalyticsCard
      daily={bundle.reflection_daily ?? []}
      trend={sectionTrend(bundle.results ?? [], SECTION_KEY)}
      insights={sectionInsights(bundle.insights ?? [], SECTION_KEY)}
      relationships={sectionRelationships(bundle.results ?? [], SECTION_KEY)}
      windowDays={rangeDays}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0.2}
    />
  );
});

/** Built-in: reflection is a cross-cutting capture, not an agent. */
export const reflectionAnalyticsCard: AnalyticsCardEntry = {
  id: "reflection",
  agentKey: null,
  sectionKey: SECTION_KEY,
  order: 60,
  Render,
};