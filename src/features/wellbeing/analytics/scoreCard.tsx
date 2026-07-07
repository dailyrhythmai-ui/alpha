import { memo, useEffect, useMemo, useState } from "react";
import {
  WellnessScorePill,
  sectionInsights,
  type WellnessTrend,
} from "@/features/analytics";
import { callAppTool } from "@/modules/agents/app-client";
import {
  deriveWindowTrend,
  type WellnessWindowResponse,
} from "@/features/wellbeing";
import type {
  AnalyticsCardEntry,
  AnalyticsCardProps,
} from "@/modules/analytics/agent-registry";
import { useAnalyticsBundleContext } from "@/modules/analytics/AnalyticsBundleContext";

const SECTION_KEY = "wellness_score";

const Render = memo(function WellnessScoreCardRender({
  bundle,
  rangeDays,
}: AnalyticsCardProps) {
  const { windowStart, windowEnd } = useAnalyticsBundleContext();
  const [wellnessWindow, setWellnessWindow] = useState<WellnessWindowResponse | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await callAppTool<WellnessWindowResponse>("read_wellbeing_window", {
          days: rangeDays,
          window_start: windowStart,
          window_end: windowEnd,
        });
        if (alive) setWellnessWindow(res);
      } catch (err) {
        console.error("read_wellbeing_window failed", err);
      }
    };
    void load();
    const handler = () => {
      void load();
    };
    window.addEventListener("aria:data-changed", handler);
    return () => {
      alive = false;
      window.removeEventListener("aria:data-changed", handler);
    };
  }, [rangeDays, windowStart, windowEnd]);

  const insightsList = bundle?.insights ?? [];
  const insights = useMemo(
    () => sectionInsights(insightsList, "wellness"),
    [insightsList],
  );
  const composite = wellnessWindow?.composite ?? null;
  const trend: WellnessTrend = useMemo(
    () => deriveWindowTrend(wellnessWindow ?? null),
    [wellnessWindow],
  );

  const results = bundle?.results ?? [];

  return (
    <WellnessScorePill
      composite={composite}
      trend={trend}
      windowDays={rangeDays}
      wellnessWindow={wellnessWindow}
      insights={insights}
      results={results}
    />
  );
});

export const wellbeingScoreAnalyticsCard: AnalyticsCardEntry = {
  id: "wellness_score",
  agentKey: "wellbeing_agent",
  sectionKey: SECTION_KEY,
  order: 29,
  Render,
};