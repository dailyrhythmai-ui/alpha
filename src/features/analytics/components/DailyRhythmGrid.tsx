import { memo, useMemo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import type { WeekGridDay } from "../hooks/useRhythmOverview";

interface Props {
  weekGrid: WeekGridDay[];
  loading: boolean;
  bestDay: string | null;
  weakestSection: string | null;
  onToggle: () => void;
}

export const DailyRhythmGrid = memo(function DailyRhythmGrid({
  weekGrid,
  loading,
  bestDay,
  weakestSection,
  onToggle,
}: Props) {
  const sections = useMemo(() => {
    if (weekGrid.length === 0) return [];
    return weekGrid[0].sections.map((s) => s.name);
  }, [weekGrid]);

  if (loading) return <Skeleton className="h-[280px] rounded-2xl" />;

  if (weekGrid.length === 0) {
    return (
      <div className="glass-card rounded-2xl border border-border/30 p-4 text-center">
        <p className="text-sm text-muted-foreground">Keep logging to see your weekly picture.</p>
      </div>
    );
  }

  return (
    <motion.div
      key="rhythm-grid"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
      className="glass-card h-[280px] overflow-hidden rounded-2xl border border-border/30 p-4"
    >
      <div className="mb-1 flex items-start justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">Daily rhythm</h2>
          <p className="text-[11px] text-muted-foreground">
            See which parts of your rhythm held together.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="mt-0.5 shrink-0 rounded-full border border-border/40 bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary transition-all hover:bg-primary/20"
        >
          Weekly
        </button>
      </div>

      <div className="mt-2 flex flex-col gap-0">
        <div className="flex items-center">
          <div className="w-[72px] shrink-0" />
          <div className="grid flex-1 grid-cols-7 gap-1">
            {weekGrid.map((d) => (
              <div key={d.date} className="text-center">
                <span className="text-[10px] font-medium text-muted-foreground">{d.day}</span>
              </div>
            ))}
          </div>
        </div>

        {sections.map((label, si) => (
          <div key={`${label}-${si}`} className="flex items-center py-[3px]">
            <div className="w-[72px] shrink-0 overflow-hidden">
              <span className="block truncate text-[10px] text-muted-foreground">{label}</span>
            </div>
            <div className="grid flex-1 grid-cols-7 gap-1">
              {weekGrid.map((dayData) => {
                const sec = dayData.sections[si];
                return (
                  <div key={dayData.date} className="flex justify-center">
                    <div
                      className={cn(
                        "h-3 w-3 rounded-full transition-colors",
                        sec?.status === "done"
                          ? "bg-emerald-500"
                          : sec?.status === "partial"
                            ? "bg-[hsl(25,95%,50%)]"
                            : "bg-muted/40",
                      )}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Done
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[hsl(25,95%,50%)]" /> Partial
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-muted/40" /> No data
          </span>
        </div>
        {(bestDay || weakestSection) && (
          <div className="flex gap-3 text-right">
            {bestDay && (
              <span>
                Best: <span className="font-medium text-foreground">{bestDay}</span>
              </span>
            )}
            {weakestSection && (
              <span>
                Weak: <span className="font-medium text-foreground">{weakestSection}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
});
