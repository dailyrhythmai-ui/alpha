import { memo, useEffect, useMemo, useState, lazy, Suspense } from "react";
import { sectionInsights } from "@/features/analytics";
import { callAppTool } from "@/modules/agents/app-client";
import type { WellnessWindowResponse } from "@/features/wellbeing";
import type {
  AnalyticsCardEntry,
  AnalyticsCardProps,
} from "@/modules/analytics/agent-registry";
import { useAnalyticsBundleContext } from "@/modules/analytics/AnalyticsBundleContext";

const SECTION_KEY = "wellness";

// Heavy block (charts, per-pillar drilldowns) — load on demand.
const WellnessAnalyticsBlock = lazy(() =>
  import("@/features/analytics/components/WellnessAnalyticsBlock").then((m) => ({
    default: m.WellnessAnalyticsBlock,
  })),
);

function WellnessFallback() {
  return (
    <div className="rounded-2xl bg-card/80 p-[18px] backdrop-blur-sm">
      <div className="h-4 w-32 animate-pulse rounded bg-muted/60" />
      <div className="mt-3 h-20 w-full animate-pulse rounded-xl bg-muted/40" />
    </div>
  );
}

const Render = memo(function WellnessCardRender({
  bundle,
  rangeDays,
  expandedSection,
  toggleSection,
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
    () => sectionInsights(insightsList, SECTION_KEY),
    [insightsList],
  );
  if (!bundle) return null;
  return (
    <Suspense fallback={<WellnessFallback />}>
      <WellnessAnalyticsBlock
        results={bundle.results ?? []}
        wellnessDaily={bundle.wellness_daily ?? []}
        daysCovered={bundle.observations_summary?.days_covered ?? 0}
        windowDays={rangeDays}
        wellnessWindow={wellnessWindow}
        insights={insights}
        isExpanded={expandedSection === SECTION_KEY}
        onToggle={() => toggleSection(SECTION_KEY)}
        delay={0.08}
        windowStart={windowStart}
        windowEnd={windowEnd}
      />
    </Suspense>
  );
});

export const wellbeingAnalyticsCard: AnalyticsCardEntry = {
  id: "wellness",
  agentKey: "wellbeing_agent",
  sectionKey: SECTION_KEY,
  order: 30,
  Render,
};