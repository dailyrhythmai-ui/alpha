import { useEffect, useMemo, useRef } from "react";
import { ChevronDown, UserCog, Plus } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { WellnessDay, WellnessEmptyReason, WellnessMetricKey } from "../wellness";
import { summarizeWellnessCounts } from "../wellness";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { TrendPulsePopover } from "./TrendPulsePopover";
import { MoodScatterChart } from "@/features/wellbeing/analytics/MoodScatterChart";
import { PillarTimeline } from "@/features/wellbeing/analytics/PillarTimeline";
import type { PillarSeries } from "@/features/wellbeing/analytics/usePillarDailySeries";

function dotClass(status: WellnessDay["status"]): string {
  if (status === "good") return "bg-success";
  if (status === "okay") return "bg-amber-400";
  if (status === "bad") return "bg-destructive/70";
  return "bg-muted/30";
}

/**
 * Quantitative summary for a pillar — what the user *actually did* alongside
 * how they *rated* it. Hydration is glasses, nutrition and activity are kcal.
 *
 * `targetMode` distinguishes "more is better" streams (hydration / activity
 * burnt) from calories where both over- and under-eating count as off-target,
 * so the "hit days" semantics match the user's mental model.
 */
export interface WellnessQuantSummary {
  metric: WellnessMetricKey;
  unit: "glasses" | "kcal";
  /** Window average of the raw daily total. */
  avg: number | null;
  /** Latest target (e.g. 8 glasses, 2200 kcal). */
  target: number | null;
  /** Number of days the user hit the target (semantics depend on targetMode). */
  hitDays: number | null;
  /** Days the user logged this specific stream within the window. */
  loggedDays: number;
  targetMode: "atOrAbove" | "within";
}

function formatQuantValue(value: number, unit: WellnessQuantSummary["unit"]): string {
  if (unit === "glasses") {
    // One decimal looks natural for "5.7 glasses"; whole numbers stay clean.
    return Number.isInteger(value) ? `${value}` : value.toFixed(1);
  }
  return `${Math.round(value)}`;
}

export interface WellnessSubCardProps {
  icon: LucideIcon;
  title: string;
  days: WellnessDay[];
  isOpen: boolean;
  onToggle: () => void;
  trend: SectionTrendSummary;
  relationships: AnalyticsResultRow[];
  insights?: AnalyticsInsight[];
  /** Quantitative companion (glasses / kcal). Null = pillar has no quant twin. */
  quant?: WellnessQuantSummary | null;
  /** Per-day series for this pillar across the page's range. Null hides the chart. */
  series?: PillarSeries | null;
  /** Which pillar this card is — drives chart selection. */
  metric: WellnessMetricKey;
  /**
   * Why the tile has nothing to rate yet — drives the friendly inline prompt
   * instead of a red "Bad" rating on a user who never logged anything.
   */
  emptyReason?: WellnessEmptyReason;
}

export function WellnessSubCard({
  icon: Icon,
  title,
  days,
  isOpen,
  onToggle,
  trend,
  relationships,
  insights,
  quant,
  series,
  metric,
  emptyReason,
}: WellnessSubCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stats = useMemo(() => summarizeWellnessCounts(days), [days]);
  const navigate = useNavigate();

  // Auto-collapse when scrolled out of view
  useEffect(() => {
    if (!isOpen || !ref.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) onToggle();
      },
      { threshold: 0.1 },
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [isOpen, onToggle]);

  const summaryText =
    emptyReason === "no_target"
      ? "Profile needed"
      : stats.tracked === 0
        ? "Not logged yet"
        : `${stats.good}/${stats.tracked} good`;

  // Hydration / nutrition / activity tone is auto-derived from glasses /
  // kcal vs. targets when the user (or Aria) didn't tap an explicit rating.
  // Mood always comes from the user's tag — never derived.
  const isDerivable = quant != null;

  // Compact quant chip shown on the collapsed row, e.g. "5.7 / 8 glasses" or
  // "1850 kcal". Only renders when we actually have an average; never invents.
  const quantChip = useMemo<string | null>(() => {
    if (!quant || quant.avg === null) return null;
    const avg = formatQuantValue(quant.avg, quant.unit);
    if (quant.target !== null) {
      const target = formatQuantValue(quant.target, quant.unit);
      return `${avg} / ${target} ${quant.unit}`;
    }
    return `${avg} ${quant.unit}`;
  }, [quant]);

  // Strict factual line — counts only, no invented coaching or fake quotes.
  // Written explanations live in the Explain panel (TrendPulsePopover →
  // analytics_insights).
  const factSummary = useMemo(() => {
    const lc = title.toLowerCase();
    if (stats.tracked === 0) return `No ${lc} logs yet.`;
    if (stats.tracked <= 2)
      return `${stats.tracked} ${lc} log${stats.tracked === 1 ? "" : "s"} so far, need a few more days for a trend.`;
    return `${stats.good} good · ${stats.okay} okay · ${stats.bad} poor across ${stats.tracked} tracked days.`;
  }, [stats, title]);

  // Rating-vs-target reality check. Only rendered when we have BOTH a quant
  // summary AND tracked self-ratings — otherwise we'd be inventing a story.
  // Pure counts, no coaching language.
  const quantSummary = useMemo<string | null>(() => {
    if (!quant || quant.avg === null || quant.loggedDays <= 0) return null;
    const avg = formatQuantValue(quant.avg, quant.unit);
    const verb = quant.unit === "kcal" ? "averaged" : "averaged";
    const lead = `You ${verb} ${avg} ${quant.unit} per day`;
    if (quant.target === null) return `${lead}.`;
    const target = formatQuantValue(quant.target, quant.unit);
    const hit = typeof quant.hitDays === "number" ? quant.hitDays : null;
    const denom = quant.loggedDays;
    const targetWord = quant.targetMode === "within" ? "within your target" : "at or above target";
    if (hit !== null && denom > 0) {
      return `${lead} (target ${target}). ${hit}/${denom} days ${targetWord}.`;
    }
    return `${lead} (target ${target}).`;
  }, [quant]);

  // Parity lead for sub-cards without a quant target (mood). Counts only, no
  // invented coaching. Skipped when too thin to be useful.
  const moodSummary = useMemo<string | null>(() => {
    if (metric !== "mood") return null;
    if (stats.tracked < 3) return null;
    return `You logged mood ${stats.good}× good, ${stats.okay}× okay, ${stats.bad}× bad across the last ${stats.tracked} days.`;
  }, [metric, stats]);

  const popoverLead = quantSummary ?? moodSummary;

  // Honest empty-state sentence shown in the popover when there's no
  // insight + no quant lead. Keeps the chevron consistent across pillars.
  const emptyState = useMemo<string | null>(() => {
    const lc = title.toLowerCase();
    const n = stats.tracked;
    if (n === 0) return `Nothing logged for ${lc} yet this week — log a few days to unlock a trend read.`;
    if (n < 3) return `Only ${n} ${lc} log${n === 1 ? "" : "s"} so far — keep logging to unlock a written trend.`;
    return `Tracked ${n} days of ${lc} — not enough variation yet for a written trend.`;
  }, [stats.tracked, title]);

  return (
    <div ref={ref} className="border-b border-border/20 last:border-0">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2.5 px-1 py-2.5 text-left focus:outline-none"
      >
        <Icon className="h-4 w-4 text-primary" />
        <div className="flex-1 min-w-0">
          <span className="block text-xs font-medium text-foreground">{title}</span>
          {quantChip && (
            <span className="block truncate text-[10px] tabular-nums text-muted-foreground/80">
              {quantChip}
            </span>
          )}
        </div>

        <div className="mr-1 flex items-center gap-1">
          {days.map((d) => (
            <span key={d.date} className={cn("h-1.5 w-1.5 rounded-full", dotClass(d.status))} />
          ))}
        </div>

        <span className="mr-1 text-[10px] tabular-nums text-muted-foreground">{summaryText}</span>

        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
            isOpen && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 px-1 pb-3">
              <div className="flex items-end gap-2">
                {days.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className={cn("h-4 w-4 rounded-full", dotClass(d.status))} />
                    <span className="text-[9px] font-medium text-muted-foreground">{d.label}</span>
                  </div>
                ))}
              </div>

              {emptyReason === "no_target" && (
                <div className="rounded-xl border border-border/30 bg-muted/10 p-3">
                  <p className="text-[11px] leading-snug text-foreground/90">
                    We need your height, weight, age and gender to calculate a
                    personal calorie target before we can rate nutrition.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigate({ to: "/home", hash: "open-body-metrics" });
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary/15 px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-primary/25"
                  >
                    <UserCog className="h-3 w-3" />
                    Complete profile
                  </button>
                </div>
              )}

              {emptyReason === "untracked" && (
                <div className="rounded-xl border border-border/30 bg-muted/10 p-3">
                  <p className="text-[11px] leading-snug text-foreground/90">
                    Nothing logged here yet — once you start logging {title.toLowerCase()} you'll
                    see good / okay / bad days appear.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigate({ to: "/home", hash: `log-${metric}` });
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary/15 px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-primary/25"
                  >
                    <Plus className="h-3 w-3" />
                    Log {title.toLowerCase()}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-3 text-[9px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-success" />
                  Good
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
                  Okay
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-destructive/70" />
                  Bad
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-muted/30" />
                  No data
                </span>
              </div>

              {isDerivable && (
                <p className="text-[10px] leading-snug text-muted-foreground/70">
                  Auto-suggested from your logs vs. target. Set or override on the Progress page.
                </p>
              )}

              {metric !== "mood" && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-muted/10 p-2.5 text-center">
                    <p className="mb-0.5 text-[10px] text-muted-foreground">Good</p>
                    <p className="text-sm font-semibold text-success">{stats.good}</p>
                  </div>
                  <div className="rounded-xl bg-muted/10 p-2.5 text-center">
                    <p className="mb-0.5 text-[10px] text-muted-foreground">Okay</p>
                    <p className="text-sm font-semibold text-amber-400">{stats.okay}</p>
                  </div>
                  <div className="rounded-xl bg-muted/10 p-2.5 text-center">
                    <p className="mb-0.5 text-[10px] text-muted-foreground">Bad</p>
                    <p className="text-sm font-semibold text-destructive/70">{stats.bad}</p>
                  </div>
                </div>
              )}

              {series && (() => {
                if (metric === "mood") {
                  if (series.mood.points.length === 0) return null;
                  return (
                    <div className="mt-1 border-t border-border/20 pt-3">
                      <MoodScatterChart points={series.mood.points} dates={series.dates} />
                    </div>
                  );
                }
                const sub = series[metric];
                if (!sub) return null;
                const todayTotal = sub.points.at(-1)?.value ?? 0;
                const hasData = sub.events.length > 0 || todayTotal > 0;
                if (!hasData) return null;
                return (
                  <div className="mt-1 border-t border-border/20 pt-3">
                    <PillarTimeline
                      events={sub.events}
                      dates={series.dates}
                      unit={sub.unit}
                      todayTotal={todayTotal}
                      target={quant?.target ?? null}
                      tone={metric}
                    />
                  </div>
                );
              })()}

              <TrendPulsePopover
                trend={trend}
                relationships={relationships}
                insights={insights}
                label={title}
                evidence={popoverLead ? <p>{popoverLead}</p> : undefined}
                emptyState={emptyState}
              >
                <p className="text-[11px] text-muted-foreground">{factSummary}</p>
              </TrendPulsePopover>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
