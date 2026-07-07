import { memo, useMemo } from "react";
import { HabitAnalyticsCard } from "@/features/habits";
import {
  sectionInsights,
  sectionRelationships,
  sectionTrend,
} from "@/features/analytics";
import type {
  AnalyticsCardEntry,
  AnalyticsCardProps,
} from "@/modules/analytics/agent-registry";

const SECTION_KEY = "habit";

const Render = memo(function HabitCardRender({ bundle }: AnalyticsCardProps) {
  const results = bundle?.results ?? [];
  const insightsList = bundle?.insights ?? [];
  const trend = useMemo(() => sectionTrend(results, SECTION_KEY), [results]);
  const insights = useMemo(() => sectionInsights(insightsList, SECTION_KEY), [insightsList]);
  const relationships = useMemo(
    () => sectionRelationships(results, SECTION_KEY),
    [results],
  );
  // HabitAnalyticsCard fetches its own check-in history client-side. We also
  // forward any matching analytics rows so the trend dropdown can show the
  // real `analytics_insights` row when the pipeline produces one.
  return (
    <HabitAnalyticsCard trend={trend} insights={insights} relationships={relationships} />
  );
});

export const habitAnalyticsCard: AnalyticsCardEntry = {
  id: "habit",
  agentKey: "habit_agent",
  sectionKey: "habit",
  order: 15,
  Render,
};