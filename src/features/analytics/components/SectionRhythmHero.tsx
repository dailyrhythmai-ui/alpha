import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useRhythmOverview } from "../hooks/useRhythmOverview";
import { WeeklyCompletionCard } from "./WeeklyCompletionCard";
import { DailyRhythmGrid } from "./DailyRhythmGrid";
import { useDataSync } from "@/hooks/useDataSync";
import { useAuthReady } from "@/hooks/useAuthReady";

export function SectionRhythmHero({
  windowDays = 30,
  engagement,
  windowStart,
  windowEnd,
}: {
  windowDays?: number;
  engagement?: { days: number; window: number; pct: number } | null;
  windowStart?: string;
  windowEnd?: string;
}) {
  const [weeklyMode, setWeeklyMode] = useState(false);
  const overview = useRhythmOverview(windowDays, { windowStart, windowEnd });
  const { ready, user } = useAuthReady();
  // Keep the rhythm grid in lock-step with progress writes from any page.
  useDataSync({
    enabled: Boolean(ready && user),
    onRefresh: overview.reload,
    realtime: { userId: user?.id, tables: ["progress_logs"] },
    debounceMs: 400,
  });

  return (
    <div className="h-[280px]">
      <AnimatePresence mode="wait">
        {weeklyMode ? (
          <WeeklyCompletionCard
            key="weekly"
            totalDays={overview.totalDays}
            rangeDays={overview.rangeDays}
            streak={overview.streak}
            completionPct={overview.completionPct}
            perSection={overview.perSection}
            mostLogged={overview.mostLogged}
            mostMissed={overview.mostMissed}
            loading={overview.loading}
            onToggle={() => setWeeklyMode(false)}
            engagement={engagement}
          />
        ) : (
          <DailyRhythmGrid
            key="daily"
            weekGrid={overview.weekGrid}
            loading={overview.loading}
            bestDay={overview.bestDay}
            weakestSection={overview.weakestSection}
            onToggle={() => setWeeklyMode(true)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
