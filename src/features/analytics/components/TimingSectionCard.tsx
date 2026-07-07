import { memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Clock, Target, type LucideIcon } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { buildCurrentWeek, driftSummary, formatTime12, TONE_BG, TONE_TEXT } from "../timing";
import { TimingDriftStrip, TimingDriftLegend } from "./TimingDriftStrip";
import { TrendPulsePopover } from "./TrendPulsePopover";

export type TimingDailyRow = {
  log_date: string;
  actual_time: string | null;
  quality_score?: number | null;
};

interface Props {
  title: string;
  blurb: string;
  icon: LucideIcon;
  daily: TimingDailyRow[];
  target: string | null;
  trend: SectionTrendSummary;
  insights: AnalyticsInsight[];
  relationships: AnalyticsResultRow[];
  noun: string; // "morning" or "night"
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
  /** Minimum |delta| (minutes) before an early day flips amber. Defaults to on-time window. */
  earlyThresholdMin?: number;
}

export const TimingSectionCard = memo(function TimingSectionCard({
  title,
  blurb,
  icon: Icon,
  daily,
  target,
  trend,
  insights,
  relationships,
  noun,
  isExpanded,
  onToggle,
  delay = 0,
  earlyThresholdMin,
}: Props) {
  const days = useMemo(
    () => buildCurrentWeek(daily, (r) => r.actual_time, target, 15, earlyThresholdMin),
    [daily, target, earlyThresholdMin],
  );

  const tracked = days.filter((d) => d.status !== "no_data");
  const onTimeCount = tracked.filter((d) => d.status === "on_time").length;
  const onTimePct = tracked.length > 0 ? Math.round((onTimeCount / tracked.length) * 100) : 0;
  const hasData = tracked.length > 0;

  const avgDelta =
    tracked.length > 0
      ? Math.round(tracked.reduce((s, d) => s + (d.deltaMin ?? 0), 0) / tracked.length)
      : null;
  const drift = driftSummary(avgDelta);

  const factSummary = hasData
    ? `${onTimeCount} of ${tracked.length} ${noun}${tracked.length === 1 ? "" : "s"} on target`
    : `No ${noun}s logged yet`;

  // Quant-style lead so the popover always opens with a real factual sentence
  // (matches the hydration/nutrition/activity behaviour). Counts only.
  const factLead = useMemo<string | null>(() => {
    if (!hasData || tracked.length < 1) return null;
    const denom = tracked.length;
    const nounPl = `${noun}${denom === 1 ? "" : "s"}`;
    if (typeof avgDelta === "number" && Math.abs(avgDelta) >= 1) {
      const mins = Math.abs(avgDelta);
      const earlyCut = earlyThresholdMin ?? 16;
      // Don't say "X min early" while the dots still read green — keep the
      // popover lead consistent with the dot colour for the same window.
      if (avgDelta < 0 && mins < earlyCut) {
        return `You hit your target on ${onTimeCount}/${denom} tracked ${nounPl}.`;
      }
      const dir = avgDelta < 0 ? "early" : "late";
      return `You averaged ${mins} min ${dir} of your target across ${denom} tracked ${nounPl} — ${onTimeCount}/${denom} on time.`;
    }
    return `You hit your target on ${onTimeCount}/${denom} tracked ${nounPl}.`;
  }, [hasData, tracked.length, avgDelta, onTimeCount, noun, earlyThresholdMin]);

  // Honest empty-state sentence used by the popover when there is no insight
  // row and no quant lead yet. Keeps the chevron visible on thin sections.
  const emptyState = useMemo<string | null>(() => {
    const n = tracked.length;
    const nounPl = (k: number) => `${noun}${k === 1 ? "" : "s"}`;
    if (n === 0) return `Nothing logged for ${title.toLowerCase()} yet this week — log a few ${nounPl(2)} to unlock a trend read.`;
    if (n < 3) return `Only ${n} ${nounPl(n)} logged so far — keep logging to unlock a written trend.`;
    return `Tracked ${n} ${nounPl(n)} — not enough variation yet for a written trend.`;
  }, [tracked.length, noun, title]);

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
            <Icon className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          </div>
          <p className="text-xs text-muted-foreground">{blurb}</p>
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
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1 rounded-xl bg-muted/10 p-3">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Your target
                    </span>
                  </div>
                  <span className="text-base font-semibold text-foreground">
                    {formatTime12(target, ",")}
                  </span>
                </div>
                <div className="flex flex-col gap-2 rounded-xl bg-muted/10 p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        On time
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-foreground">
                      {hasData ? `${onTimePct}%` : ","}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted/20">
                    <div
                      className="h-full rounded-full bg-success transition-all duration-500"
                      style={{ width: `${onTimePct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {hasData
                      ? `${onTimeCount} of ${tracked.length} ${noun}s on target`
                      : "No data yet"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className={`h-2 w-2 rounded-full ${TONE_BG[drift.tone]}`} />
                <span className={`text-xs font-medium ${TONE_TEXT[drift.tone]}`}>{drift.text}</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  This week
                </span>
                <TimingDriftStrip days={days} />
                <TimingDriftLegend />
              </div>

              <TrendPulsePopover
                trend={trend}
                relationships={relationships}
                insights={insights}
                label={title}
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
