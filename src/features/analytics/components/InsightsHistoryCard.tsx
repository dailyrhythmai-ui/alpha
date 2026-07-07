import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, History } from "lucide-react";
import type { AnalyticsInsight } from "../types";
import { scopeOf } from "../insightView";
import { WeeklyInsightRow } from "./WeeklyInsightCard";

/** ISO `YYYY-MM-DD` for the Monday of the user's current local week. */
function currentWeekMondayIso(now: Date = new Date()): string {
  const dow = now.getDay(); // 0=Sun..6=Sat
  const sinceMon = (dow + 6) % 7;
  const mon = new Date(now);
  mon.setHours(0, 0, 0, 0);
  mon.setDate(now.getDate() - sinceMon);
  return `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, "0")}-${String(mon.getDate()).padStart(2, "0")}`;
}

export function InsightsHistoryCard({ insights }: { insights: AnalyticsInsight[] }) {
  const [open, setOpen] = useState(false);

  // Past Insights = every weekly insight whose window closed BEFORE the current
  // local week's Monday, newest first. The current week's insight stays in the
  // Weekly tab — once Monday hits, it naturally falls into this list.
  const archived = useMemo(() => {
    const monday = currentWeekMondayIso();
    return insights
      // Past Insights is a clean archive of LLM-authored weekly recaps only.
      // Deterministic `weekly` correlation rows surface under Raw signals in
      // the Weekly tab drawer instead.
      .filter((i) => i.insight_type === "ai_weekly")
      .filter((i) => {
        const end = (i.window_end ?? i.created_at ?? "").slice(0, 10);
        return end && end < monday;
      })
      .sort((a, b) =>
        (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at),
      );
  }, [insights]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl bg-card/80 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex w-full items-center justify-between focus:outline-none"
      >
        <div className="flex items-center gap-2">
          <History className="h-3.5 w-3.5 text-muted-foreground/60" />
          <span className="text-xs font-medium text-muted-foreground">
            Past Insights{archived.length > 0 ? ` · ${archived.length}` : ""}
          </span>
        </div>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25 }}>
          <ChevronDown className="h-3 w-3 text-muted-foreground/40" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-3">
              {archived.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-muted-foreground/50">
                  Past weekly insights will appear here once the week ends.
                </p>
              ) : (
                archived.map((i) => <WeeklyInsightRow key={i.id} insight={i} />)
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
