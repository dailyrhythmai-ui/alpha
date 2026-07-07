import { memo, useMemo } from "react";
import { SectionRhythmHero, curateEngagement } from "@/features/analytics";
import type { AnalyticsSectionProps } from "../engine-registry";
import { useAnalyticsBundleContext } from "../AnalyticsBundleContext";

export const ArchieCoreSection = memo(function ArchieCoreSection({
  rangeDays,
}: AnalyticsSectionProps) {
  const { bundle, windowStart, windowEnd } = useAnalyticsBundleContext();
  const engagement = useMemo(() => {
    const row = curateEngagement(bundle?.results ?? []);
    if (!row) return null;
    const v = row.value_json ?? {};
    const days = typeof v.days_logged === "number" ? v.days_logged : 0;
    const window = typeof v.window_days === "number" ? v.window_days : rangeDays;
    const rate =
      typeof v.completion_rate === "number" ? v.completion_rate : days / Math.max(1, window);
    return { days, window, pct: Math.round(rate * 100) };
  }, [bundle?.results, rangeDays]);

  return (
    <div className="space-y-6">
      <SectionRhythmHero
        windowDays={rangeDays}
        engagement={engagement}
        windowStart={windowStart}
        windowEnd={windowEnd}
      />
    </div>
  );
});
