import { memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Briefcase, ChevronDown } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { todayIsoInZone, shiftIsoDate } from "@/lib/local-date";
import { dayLabelFor } from "../timing";
import { TrendPulsePopover } from "./TrendPulsePopover";
import { ProgressRing } from "@/design-system";

export type WorkDailyRow = {
  log_date: string;
  start_time: string | null;
  end_time: string | null;
  home_arrival_time: string | null;
  arrived_on_time: boolean | null;
  left_on_time: boolean | null;
  got_home_on_time: boolean | null;
};

interface Props {
  daily: WorkDailyRow[];
  trend: SectionTrendSummary;
  insights: AnalyticsInsight[];
  relationships: AnalyticsResultRow[];
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
}

function PctRing({ pct, label }: { pct: number | null; label: string }) {
  if (pct === null) {
    return (
      <div className="flex flex-col items-center gap-1">
        <span className="text-xl font-bold text-muted-foreground">,</span>
        <span className="text-center text-[9px] leading-tight text-muted-foreground">{label}</span>
      </div>
    );
  }
  const tone: "success" | "warning" | "danger" =
    pct >= 70 ? "success" : pct >= 40 ? "warning" : "danger";
  return (
    <div className="flex flex-col items-center gap-1">
      <ProgressRing value={pct} size={56} strokeWidth={4} tone={tone} />
      <span className="text-center text-[9px] leading-tight text-muted-foreground">{label}</span>
    </div>
  );
}

export const WorkAnalyticsCard = memo(function WorkAnalyticsCard({
  daily,
  trend,
  insights,
  relationships,
  isExpanded,
  onToggle,
  delay = 0,
}: Props) {
  const days = useMemo(() => {
    const today = todayIsoInZone();
    const byDate = new Map(daily.map((r) => [r.log_date, r]));
    const out: Array<{ iso: string; day: string; worked: boolean | null }> = [];
    for (let i = 6; i >= 0; i--) {
      const iso = shiftIsoDate(today, -i);
      const r = byDate.get(iso);
      const worked = r
        ? r.arrived_on_time != null ||
          r.left_on_time != null ||
          r.got_home_on_time != null ||
          !!r.start_time ||
          !!r.end_time
        : null;
      out.push({ iso, day: dayLabelFor(iso), worked });
    }
    return out;
  }, [daily]);

  const workedDays = days.filter((d) => d.worked === true);
  const hasData = workedDays.length > 0;

  function calcPct(pick: (r: WorkDailyRow) => boolean | null): number | null {
    const valid = daily.filter((r) => pick(r) !== null);
    if (valid.length === 0) return null;
    return Math.round((valid.filter((r) => pick(r) === true).length / valid.length) * 100);
  }

  const arrivedPct = calcPct((r) => r.arrived_on_time);
  const leftWorkPct = calcPct((r) => r.left_on_time);
  const gotHomePct = calcPct((r) => r.got_home_on_time);

  const factSummary = hasData
    ? `Worked ${workedDays.length} of 7 days`
    : "No work days logged yet";

  // Quant lead — counts of on-time arrivals/departures across logged workdays.
  const factLead = useMemo<string | null>(() => {
    if (!hasData) return null;
    const parts: string[] = [];
    const onTime = (label: string, pick: (r: WorkDailyRow) => boolean | null) => {
      const valid = daily.filter((r) => pick(r) !== null);
      if (valid.length === 0) return;
      const hits = valid.filter((r) => pick(r) === true).length;
      parts.push(`${label} on ${hits}/${valid.length}`);
    };
    onTime("arrived on time", (r) => r.arrived_on_time);
    onTime("left on time", (r) => r.left_on_time);
    onTime("got home on time", (r) => r.got_home_on_time);
    if (parts.length === 0) {
      return `You logged ${workedDays.length} workday${workedDays.length === 1 ? "" : "s"} this week.`;
    }
    return `Across ${workedDays.length} logged workday${workedDays.length === 1 ? "" : "s"}: ${parts.join(", ")}.`;
  }, [daily, hasData, workedDays.length]);

  const emptyState = useMemo<string | null>(() => {
    const n = workedDays.length;
    if (n === 0) return "Nothing logged for work yet this week — log a few workdays to unlock a trend read.";
    if (n < 3) return `Only ${n} workday${n === 1 ? "" : "s"} logged so far — keep logging to unlock a written trend.`;
    return `Tracked ${n} workdays — not enough variation yet for a written trend.`;
  }, [workedDays.length]);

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
            <Briefcase className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Work</h2>
          </div>
          <p className="text-xs text-muted-foreground">How your work timing held up this week</p>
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
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-muted/10 p-3 text-center">
                  <span className="text-xl font-bold text-foreground">
                    {hasData ? workedDays.length : ","}
                  </span>
                  <p className="mt-0.5 text-[9px] text-muted-foreground">Days worked</p>
                </div>
                <div className="rounded-xl bg-muted/10 p-3 text-center">
                  <PctRing pct={arrivedPct} label="Arrived on time" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-muted/10 p-3 text-center">
                  <PctRing pct={leftWorkPct} label="Left work on time" />
                </div>
                <div className="rounded-xl bg-muted/10 p-3 text-center">
                  <PctRing pct={gotHomePct} label="Got home on time" />
                </div>
              </div>

              <div className="flex items-center gap-1">
                {days.map((d) => (
                  <div key={d.iso} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[9px] text-muted-foreground">{d.day}</span>
                    {d.worked === null ? (
                      <div className="h-5 w-5 rounded-full bg-muted/20" />
                    ) : d.worked ? (
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-success/20">
                        <Briefcase className="h-2.5 w-2.5 text-success" />
                      </div>
                    ) : (
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-muted/10">
                        <span className="text-[8px] text-muted-foreground">off</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <TrendPulsePopover
                trend={trend}
                relationships={relationships}
                insights={insights}
                label="Work"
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
