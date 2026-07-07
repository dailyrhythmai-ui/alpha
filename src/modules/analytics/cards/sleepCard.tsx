import { memo } from "react";
import {
  SleepAnalyticsCard,
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type { AnalyticsCardEntry, AnalyticsCardProps } from "../agent-registry";

const SECTION_KEY = "sleep";

const Render = memo(function SleepCardRender({
  bundle,
  expandedSection,
  toggleSection,
}: AnalyticsCardProps) {
  if (!bundle) return null;
  return (
    <SleepAnalyticsCard
      daily={bundle.sleep_daily ?? []}
      target={bundle.targets?.sleep_time ?? null}
      trend={sectionTrend(bundle.results ?? [], SECTION_KEY)}
      insights={sectionInsights(bundle.insights ?? [], SECTION_KEY)}
      relationships={sectionRelationships(bundle.results ?? [], SECTION_KEY)}
      isExpanded={expandedSection === SECTION_KEY}
      onToggle={() => toggleSection(SECTION_KEY)}
      delay={0.16}
    />
  );
});

/** Built-in: no dedicated agent yet — promote when one ships. */
export const sleepAnalyticsCard: AnalyticsCardEntry = {
  id: "sleep",
  agentKey: null,
  sectionKey: SECTION_KEY,
  order: 50,
  Render,
};