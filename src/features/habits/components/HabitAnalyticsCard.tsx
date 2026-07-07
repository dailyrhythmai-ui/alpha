/**
 * HabitAnalyticsCard
 *
 * Reads `progress_logs` for `prg_habit_completion` over the last 6 weeks (42 days)
 * and the active habit definition from `agent_routines`. Computes
 * stats (check-ins / streak / completion %) entirely client-side and renders
 * the 6-week dot grid + Archie quote dropdown.
 *
 * TODO(analytics): plug in `analytics_results` for trends / associations /
 * insights once we have the per-habit pipeline. For now the dropdown only
 * shows an empty learning-state.
 */
import { memo, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Target } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { todayIsoInZone, browserTimezone, shiftIsoDate } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getHabit } from "@/server/features/habit.functions";
import { TrendPulsePopover } from "@/features/analytics/components/TrendPulsePopover";
import type { SectionTrendSummary } from "@/features/analytics/curate.section";
import type { AnalyticsInsight, AnalyticsResultRow } from "@/features/analytics/types";

const INSUFFICIENT_TREND: SectionTrendSummary = {
  current: null,
  previous: null,
  direction: "insufficient_data",
  detail_text: null,
  source: null,
};

interface HabitAnalyticsCardProps {
  trend?: SectionTrendSummary;
  insights?: AnalyticsInsight[];
  relationships?: AnalyticsResultRow[];
}

const HABIT_AGENT_KEY = "habit_agent";
const QUESTION_KEY = "prg_habit_completion";

type HabitValue = "done" | "partial" | "not_done";

const STATUS_DOT: Record<HabitValue, string> = {
  done: "bg-emerald-500",
  partial: "bg-[hsl(25,95%,50%)]",
  not_done: "bg-red-500",
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function readValue(answer: unknown): HabitValue | null {
  if (answer && typeof answer === "object" && "value" in (answer as Record<string, unknown>)) {
    const v = (answer as { value: unknown }).value;
    if (v === "done" || v === "partial" || v === "not_done") return v;
  }
  return null;
}

function build6WeekGrid(history: Map<string, HabitValue>, todayIso: string) {
  const today = new Date(`${todayIso}T12:00:00`);
  const dayOfWeek = today.getDay(); // 0=Sun
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() + mondayOffset);
  const startMonday = new Date(currentMonday);
  startMonday.setDate(startMonday.getDate() - 35);

  const weeks: { date: string; status: HabitValue | null; isFuture: boolean }[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: { date: string; status: HabitValue | null; isFuture: boolean }[] = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(startMonday);
      dt.setDate(startMonday.getDate() + w * 7 + d);
      const dateStr = dt.toISOString().slice(0, 10);
      const isFuture = dt > today;
      week.push({
        date: dateStr,
        status: isFuture ? null : (history.get(dateStr) ?? null),
        isFuture,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

type LogRow = { log_date: string; answer: unknown; updated_at: string };

export const HabitAnalyticsCard = memo(function HabitAnalyticsCard({
  trend,
  insights,
  relationships,
}: HabitAnalyticsCardProps = {}) {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const tz = browserTimezone();
  const today = todayIsoInZone(tz);

  const [habitText, setHabitText] = useState<string | null>(null);
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const since = shiftIsoDate(today, -41);
        const [habitRes, logsRes] = await Promise.all([
          callAuthedServerFn(getHabit),
          supabase
            .from("progress_logs")
            .select("log_date, answer, updated_at")
            .eq("question_key", QUESTION_KEY)
            .gte("log_date", since)
            .order("log_date", { ascending: false })
            .limit(120),
        ]);
        if (cancelled) return;
        setHabitText(habitRes?.text ?? null);
        setRows((logsRes.data ?? []) as unknown as LogRow[]);
      } catch (err) {
        console.error("[habit-analytics] load failed", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const { history, totalCheckins, streak, completionPct } = useMemo(() => {
    const h = new Map<string, HabitValue>();
    for (const r of rows) {
      const v = readValue(r.answer);
      if (!v) continue;
      if (!h.has(r.log_date)) h.set(r.log_date, v); // most recent wins (rows desc by log_date)
    }
    let doneCount = 0;
    for (const v of h.values()) if (v === "done") doneCount++;
    let cursor = today;
    let s = 0;
    if (!h.has(cursor) && h.has(shiftIsoDate(cursor, -1))) cursor = shiftIsoDate(cursor, -1);
    while (h.get(cursor) === "done") {
      s++;
      cursor = shiftIsoDate(cursor, -1);
    }
    return {
      history: h,
      totalCheckins: h.size,
      streak: s,
      completionPct: h.size > 0 ? doneCount / h.size : 0,
    };
  }, [rows, today]);

  const weeks = useMemo(() => build6WeekGrid(history, today), [history, today]);

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(HABIT_AGENT_KEY)) return null;
  if (loading) return <Skeleton className="h-40 rounded-2xl" />;

  const pct = Math.round(completionPct * 100);
  const hasHabit = !!habitText;

  const showStats = hasHabit && totalCheckins > 0;

  const factSummary = !hasHabit
    ? "No habit set yet"
    : totalCheckins === 0
      ? "No habit check-ins yet"
      : `Completed ${totalCheckins} check-in${totalCheckins === 1 ? "" : "s"} · ${streak}-day streak · ${pct}% done`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35 }}
      className="rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(45,90%,55%)]"
    >
      <div className="relative overflow-hidden rounded-2xl bg-background/10 p-5 backdrop-blur-xl">
      {/* Header, title + chevron, with subtitle below */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`${open ? "Hide" : "Show"} habit details`}
        className="flex w-full flex-col gap-1 text-left focus:outline-none"
      >
        <div className="flex w-full items-center gap-2">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur-sm">
            <Target className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 overflow-hidden">
            <h2 className="truncate text-[16px] font-semibold text-white">Habit Support</h2>
            {habitText ? (
              <p className="mt-0.5 animate-marquee whitespace-nowrap text-[11px] leading-snug text-white/75">
                "{habitText}"
              </p>
            ) : (
              <p className="mt-0.5 truncate text-[11px] italic leading-snug text-white/55">No habit set</p>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-white/70 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 pt-4">
              {/* Tiny stats above the grid */}
              <div className="text-[10px] tabular-nums text-white/70">
                {totalCheckins} check-ins · {streak}d streak · {pct}% complete
              </div>
              {/* 6-week dot grid */}
              <div className="flex flex-col gap-1">
        <div className="flex items-center">
          <div className="w-[42px] shrink-0" />
          <div className="grid flex-1 grid-cols-7 gap-1">
            {DAYS.map((d) => (
              <span key={d} className="text-center text-[9px] font-medium text-white/55">
                {d}
              </span>
            ))}
          </div>
        </div>
        {weeks.map((week, wi) => {
          const monday = new Date(`${week[0].date}T12:00:00`);
          const label = `${monday.getDate()} ${monday.toLocaleDateString(undefined, { month: "short" })}`;
          return (
            <div key={wi} className="flex items-center">
              <span className="w-[42px] shrink-0 pr-2 text-right text-[8px] text-white/50">
                {label}
              </span>
              <div className="grid flex-1 grid-cols-7 gap-1">
                {week.map((day) => (
                  <div key={day.date} className="flex justify-center">
                    <div
                      className={`h-3 w-3 rounded-full transition-colors ${
                        day.isFuture
                          ? "bg-transparent"
                          : day.status
                            ? STATUS_DOT[day.status]
                            : "bg-muted/20"
                      }`}
                      title={day.isFuture ? "" : `${day.date}: ${day.status ?? "no data"}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
              </div>

              {/* Legend */}
              <div className="flex items-center gap-3 text-[10px] text-white/70">
                <LegendItem color="bg-emerald-500" label="Done" />
                <LegendItem color="bg-[hsl(25,95%,50%)]" label="Partial" />
                <LegendItem color="bg-red-500" label="Not done" />
                <LegendItem color="bg-muted/20" label="No data" />
              </div>

              {/* Trend trigger, Archie's read */}
              <TrendPulsePopover
                trend={trend ?? INSUFFICIENT_TREND}
                relationships={relationships ?? []}
                insights={insights ?? []}
                label="Habit"
              >
                <p className="text-[11px] text-white/70">{factSummary}</p>
              </TrendPulsePopover>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      </div>
    </motion.div>
  );
});

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}
