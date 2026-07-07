import { memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Moon, ChevronDown } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { currentWeekIsosInZone } from "@/lib/local-date";
import { TrendPulsePopover } from "./TrendPulsePopover";

type DailyRow = { log_date: string; on_time: boolean | null };
type DotStatus = "wind_down" | "no_wind_down" | "no_data";

interface Props {
  daily: DailyRow[];
  trend: SectionTrendSummary;
  insights: AnalyticsInsight[];
  relationships: AnalyticsResultRow[];
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
}

const STATUS_CFG: Record<DotStatus, { cls: string; ring: string; label: string }> = {
  wind_down: { cls: "bg-success", ring: "ring-success/30", label: "Wind down" },
  no_wind_down: { cls: "bg-destructive/70", ring: "ring-destructive/20", label: "No wind down" },
  no_data: { cls: "bg-muted/35", ring: "ring-muted/10", label: "No data" },
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dayLabelFor(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return DAY_LABELS[dt.getUTCDay()] ?? "";
}

export const WindDownAnalyticsCard = memo(function WindDownAnalyticsCard({
  daily,
  trend,
  insights,
  relationships,
  isExpanded,
  onToggle,
  delay = 0,
}: Props) {
  const days = useMemo(() => {
    const byDate = new Map<string, boolean | null>();
    for (const r of daily) byDate.set(r.log_date, r.on_time);
    const out: { iso: string; day: string; status: DotStatus }[] = [];
    for (const iso of currentWeekIsosInZone()) {
      const v = byDate.has(iso) ? byDate.get(iso) : undefined;
      const status: DotStatus = v === true ? "wind_down" : v === false ? "no_wind_down" : "no_data";
      out.push({ iso, day: dayLabelFor(iso), status });
    }
    return out;
  }, [daily]);

  const windDown = days.filter((d) => d.status === "wind_down").length;
  const noWindDown = days.filter((d) => d.status === "no_wind_down").length;
  const total = windDown + noWindDown;
  const factSummary =
    total > 0
      ? `Wound down ${windDown} of ${total} evening${total === 1 ? "" : "s"}`
      : "No evenings logged yet";

  const factLead = useMemo<string | null>(() => {
    if (total === 0) return null;
    return `You wound down on time on ${windDown}/${total} logged evening${total === 1 ? "" : "s"} this week.`;
  }, [total, windDown]);

  const emptyState = useMemo<string | null>(() => {
    if (total === 0) return "Nothing logged for wind down yet this week — log a few evenings to unlock a trend read.";
    if (total < 3) return `Only ${total} evening${total === 1 ? "" : "s"} logged so far — keep logging to unlock a written trend.`;
    return `Tracked ${total} evenings — not enough variation yet for a written trend.`;
  }, [total]);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35, delay }}
      className="rounded-2xl border border-border/30 bg-card/80 p-[18px] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left focus:outline-none"
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Wind Down</h2>
          </div>
          <p className="text-xs text-muted-foreground">Did you wind down this week?</p>
        </div>
        <motion.div animate={{ rotate: isExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </motion.div>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 pt-4">
              <div className="flex items-center justify-between">
                {days.map((d) => (
                  <div key={d.iso} className="flex flex-col items-center gap-1.5">
                    <span className="text-[9px] text-muted-foreground">{d.day}</span>
                    <div
                      className={`h-3.5 w-3.5 rounded-full ring-2 ${STATUS_CFG[d.status].cls} ${STATUS_CFG[d.status].ring}`}
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {(Object.keys(STATUS_CFG) as DotStatus[]).map((k) => (
                  <div key={k} className="flex items-center gap-1">
                    <div className={`h-1.5 w-1.5 rounded-full ${STATUS_CFG[k].cls}`} />
                    <span className="text-[9px] text-muted-foreground">{STATUS_CFG[k].label}</span>
                  </div>
                ))}
              </div>

              <TrendPulsePopover
                trend={trend}
                relationships={relationships}
                insights={insights}
                label="Wind Down"
                evidence={factLead ? <p>{factLead}</p> : undefined}
                emptyState={emptyState}
              >
                <p className="text-[11px] text-muted-foreground">{factSummary}</p>
              </TrendPulsePopover>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
});
