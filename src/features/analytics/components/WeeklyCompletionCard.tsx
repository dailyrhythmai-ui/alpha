import { memo } from "react";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgressRing } from "@/design-system";
import type { SectionStat } from "../hooks/useRhythmOverview";

interface Props {
  totalDays: number;
  rangeDays: number;
  streak: number;
  completionPct: number;
  perSection: SectionStat[];
  mostLogged: string[];
  mostMissed: string[];
  loading: boolean;
  onToggle: () => void;
  engagement?: { days: number; window: number; pct: number } | null;
}

export const WeeklyCompletionCard = memo(function WeeklyCompletionCard({
  totalDays,
  rangeDays,
  streak,
  completionPct,
  perSection,
  mostLogged,
  mostMissed,
  loading,
  onToggle,
  engagement,
}: Props) {
  if (loading) return <Skeleton className="h-[280px] rounded-2xl" />;

  const sparse = totalDays < 1;

  return (
    <motion.div
      key="weekly-completion"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
      className="h-full"
    >
      <div className="glass-card flex h-[280px] flex-col gap-3 overflow-hidden rounded-2xl border border-border/30 p-4">
        <div className="mb-1 flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">Weekly completion</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              How consistently you completed each section
            </p>
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="mt-0.5 shrink-0 rounded-full border border-border/40 bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary transition-all hover:bg-primary/20"
          >
            Daily
          </button>
        </div>

        {sparse ? (
          <div>
            <span className="text-2xl font-bold text-foreground">,</span>
            <span className="mt-1 block text-[10px] text-muted-foreground">
              Log a few more days to see your completion
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <ProgressRing value={completionPct} size={72} strokeWidth={5} tone="primary" />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {totalDays} / {rangeDays} days
                  </span>{" "}
                  logged
                </span>
                {streak > 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    Current streak:{" "}
                    <span className="font-medium text-foreground">
                      {streak} {streak === 1 ? "day" : "days"}
                    </span>
                  </span>
                )}
                {mostLogged.length > 0 && (
                  <span className="truncate text-[11px] text-muted-foreground">
                    Strongest:{" "}
                    <span className="font-medium text-success">{mostLogged.join(", ")}</span>
                  </span>
                )}
                {mostMissed.length > 0 && (
                  <span className="truncate text-[11px] text-muted-foreground">
                    Weakest:{" "}
                    <span className="font-medium text-destructive">{mostMissed.join(", ")}</span>
                  </span>
                )}
              </div>
            </div>

            {perSection.length > 0 && (
              <div className="grid grid-cols-3 gap-x-3 gap-y-1 border-t border-border/20 pt-2">
                {perSection.map((sec) => (
                  <div key={sec.name} className="flex items-center justify-between">
                    <span className="truncate text-[10px] text-muted-foreground">{sec.name}</span>
                    <span className="ml-1 text-[10px] font-medium text-foreground">{sec.pct}%</span>
                  </div>
                ))}
              </div>
            )}

            {engagement && (
              <div className="mt-auto border-t border-border/20 pt-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Engagement
                    </span>
                    <span className="truncate text-[10px] text-muted-foreground">
                      <span className="font-medium text-foreground tabular-nums">
                        {engagement.days} / {engagement.window} days
                      </span>
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold tabular-nums text-foreground">
                    {engagement.pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted/60">
                  <div
                    className="h-full rounded-full bg-primary/80 transition-all duration-700"
                    style={{ width: `${Math.min(100, engagement.pct)}%` }}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
});
