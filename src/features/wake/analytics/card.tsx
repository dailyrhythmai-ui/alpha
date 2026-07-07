import { memo, useMemo } from "react";
import {
  WakeAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type {
  AnalyticsCardEntry,
  AnalyticsCardProps,
} from "@/modules/analytics/agent-registry";

const SECTION_KEY = "wake_up";

const Render = memo(function WakeCardRender({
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
    <WakeAnalyticsCard
      daily={bundle.wake_daily ?? []}
      target={bundle.targets?.wake_up_time ?? null}
      trend={trend}
      insights={insights}
      relationships={relationships}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0}
    />
  );
});

export const wakeAnalyticsCard: AnalyticsCardEntry = {
  id: "wake",
  agentKey: "wake_up_agent",
  sectionKey: SECTION_KEY,
  order: 10,
  Render,
};