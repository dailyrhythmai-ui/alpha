import { memo, useMemo } from "react";
import {
  MeditationAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type {
  AnalyticsCardEntry,
  AnalyticsCardProps,
} from "@/modules/analytics/agent-registry";

const SECTION_KEY = "meditation";

const Render = memo(function MeditationCardRender({
  bundle,
  expandedSection,
  toggleSection,
}: AnalyticsCardProps) {
  const results = bundle?.results ?? [];
  const insightsList = bundle?.insights ?? [];
  const trend = useMemo(() => sectionTrend(results, SECTION_KEY), [results]);
  const insights = useMemo(() => sectionInsights(insightsList, SECTION_KEY), [insightsList]);
  const relationships = useMemo(
    () => sectionRelationships(results, SECTION_KEY),
    [results],
  );
  if (!bundle) return null;
  return (
    <MeditationAnalyticsCard
      daily={bundle.meditation_daily ?? []}
      trend={trend}
      insights={insights}
      relationships={relationships}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0.12}
    />
  );
});

export const meditationAnalyticsCard: AnalyticsCardEntry = {
  id: "meditation",
  agentKey: "meditation_agent",
  sectionKey: SECTION_KEY,
  order: 45,
  Render,
};