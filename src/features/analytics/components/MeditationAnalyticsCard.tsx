import { memo, useMemo, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, ChevronDown } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { todayIsoInZone, shiftIsoDate } from "@/lib/local-date";
import { TrendPulsePopover } from "./TrendPulsePopover";

type DailyRow = {
  log_date: string;
  minutes: number | null;
  technique: string | null;
  mood_before: string | null;
  mood_after: string | null;
};

type DotStatus = "meditated" | "skipped" | "no_data";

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
  meditated: { cls: "bg-success", ring: "ring-success/30", label: "Meditated" },
  skipped: { cls: "bg-destructive/70", ring: "ring-destructive/20", label: "Skipped" },
  no_data: { cls: "bg-muted/35", ring: "ring-muted/10", label: "No data" },
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dayLabelFor(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return DAY_LABELS[dt.getUTCDay()] ?? "";
}

function dayFullFor(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return DAY_FULL[dt.getUTCDay()] ?? "";
}

function statusFor(row: DailyRow | undefined): DotStatus {
  if (!row) return "no_data";
  const hasSomething =
    (row.minutes != null && row.minutes > 0) ||
    !!row.technique ||
    !!row.mood_before ||
    !!row.mood_after;
  if (hasSomething) return "meditated";
  // Row exists but minutes is 0 / null and nothing else → explicit skip
  if (row.minutes === 0) return "skipped";
  return "no_data";
}

export const MeditationAnalyticsCard = memo(function MeditationAnalyticsCard({
  daily,
  trend,
  insights,
  relationships,
  isExpanded,
  onToggle,
  delay = 0,
}: Props) {
  const today = todayIsoInZone();
  const { days, meditatedCount, totalLogged, avgMinutes, totalMinutes, maxMinutes, bestDay } = useMemo(() => {
    const byDate = new Map<string, DailyRow>();
    for (const r of daily) byDate.set(r.log_date, r);
    const out: { iso: string; day: string; status: DotStatus; row?: DailyRow }[] = [];
    let count = 0;
    let logged = 0;
    let minSum = 0;
    let minN = 0;
    let maxM = 0;
    let bestIso: string | null = null;
    for (let i = 6; i >= 0; i--) {
      const iso = shiftIsoDate(today, -i);
      const row = byDate.get(iso);
      const status = statusFor(row);
      if (status !== "no_data") logged += 1;
      if (status === "meditated") {
        count += 1;
        if (row?.minutes != null && row.minutes > 0) {
          minSum += row.minutes;
          minN += 1;
          if (row.minutes > maxM) {
            maxM = row.minutes;
            bestIso = iso;
          }
        }
      }
      out.push({ iso, day: dayLabelFor(iso), status, row });
    }
    return {
      days: out,
      meditatedCount: count,
      totalLogged: logged,
      avgMinutes: minN > 0 ? Math.round(minSum / minN) : null,
      totalMinutes: minSum,
      maxMinutes: maxM,
      bestDay: bestIso,
    };
  }, [daily, today]);

  const [selectedIso, setSelectedIso] = useState<string>(today);
  useEffect(() => {
    setSelectedIso(today);
  }, [today, isExpanded]);

  // Round scale up to nearest 10 so axis labels are clean. Minimum 20 min.
  const rawMax = Math.max(maxMinutes, 20);
  const scaleMax = Math.ceil(rawMax / 10) * 10;
  const hasAnyData = totalLogged > 0;

  const headerSubtitle =
    totalMinutes > 0
      ? `${totalMinutes} min this week${avgMinutes != null ? ` · avg ${avgMinutes} min/day` : ""}`
      : "No sessions this week";

  const bestRow = bestDay ? days.find((d) => d.iso === bestDay) : null;
  const selectedDay = days.find((d) => d.iso === selectedIso);
  const selectedSummary = (() => {
    if (!selectedDay) return null;
    const label = dayFullFor(selectedIso);
    const r = selectedDay.row;
    if (selectedDay.status === "meditated") {
      const parts: string[] = [];
      if (r?.minutes != null && r.minutes > 0) parts.push(`${r.minutes} min`);
      if (r?.technique) {
        const techs = r.technique
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean)
          .map((v: string) => {
            const map: Record<string, string> = {
              breathwork: "Breathwork",
              body_scan: "Body scan",
              guided: "Guided",
              silent: "Silent",
              movement: "Movement",
            };
            return map[v] ?? v;
          });
        if (techs.length) parts.push(techs.join(", "));
      }
      if (r?.mood_before && r?.mood_after) parts.push(`${r.mood_before} → ${r.mood_after}`);
      return `${label} · ${parts.join(" · ") || "Session logged"}`;
    }
    if (selectedDay.status === "skipped") return `${label} · Skipped`;
    return `${label} · No session logged`;
  })();

  return (
    <div className="rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(255,70%,55%)]">
      <div className="relative overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl">
      <motion.article
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.35, delay }}
        className="relative z-10 p-5"
      >
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full flex-col gap-1 text-left focus:outline-none"
        >
          <div className="flex w-full items-center gap-2">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur-sm">
              <Brain className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[16px] font-semibold text-white">Meditation</h2>
              <p className="mt-0.5 truncate text-[11px] leading-snug text-white/75">{headerSubtitle}</p>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-white/70 transition-transform duration-300 ${isExpanded ? "rotate-180" : ""}`}
            />
          </div>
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
              <div className="flex flex-col gap-3 pt-4">
                {/* Lane-style 7-day chart */}
                <div className="relative">
                  {!hasAnyData && (
                    <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 z-10 flex items-center justify-center px-2">
                      <span className="text-[10px] text-white/55 text-center">
                        No sessions logged this week. Start one from Home or Progress.
                      </span>
                    </div>
                  )}
                  <div className="flex h-[124px] items-end justify-between gap-1.5">
                    {days.map((d) => {
                      const mins = d.row?.minutes ?? 0;
                      const pct =
                        mins > 0 ? Math.max(10, Math.round((mins / scaleMax) * 100)) : 0;
                      const isToday = d.iso === today;
                      const isSelected = d.iso === selectedIso;
                      const isSkipped = d.status === "skipped";
                      const isMeditated = d.status === "meditated";
                      const letterCls = isMeditated
                        ? "text-success/90"
                        : isSkipped
                          ? "text-destructive/80"
                          : "text-white/35";
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => setSelectedIso(d.iso)}
                          aria-label={`${dayFullFor(d.iso)}, ${mins > 0 ? `${mins} minutes` : isSkipped ? "skipped" : "no session"}`}
                          className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        >
                          {/* Value chip (only on selected) */}
                          <span
                            className={`h-3.5 text-[9px] leading-none tabular-nums transition-opacity ${
                              isSelected && mins > 0 ? "text-white/90 opacity-100" : "opacity-0"
                            }`}
                          >
                            {mins > 0 ? `${mins}m` : ""}
                          </span>
                          {/* Lane track */}
                          <div className="relative flex w-full max-w-[24px] flex-1 items-end justify-center overflow-hidden rounded-full bg-white/[0.06]">
                            {isMeditated && mins > 0 && (
                              <motion.div
                                initial={{ height: 0 }}
                                animate={{ height: `${pct}%` }}
                                transition={{ duration: 0.45, ease: "easeOut" }}
                                style={{ minHeight: 8 }}
                                className={`w-full rounded-full bg-gradient-to-t from-success/70 via-success to-success/95 ${
                                  isSelected
                                    ? "shadow-[0_0_12px_rgba(74,222,128,0.45)]"
                                    : ""
                                }`}
                              />
                            )}
                            {isSkipped && (
                              <div className="absolute inset-x-1 bottom-1 h-1 rounded-full bg-destructive/70" />
                            )}
                          </div>
                          {/* Day letter */}
                          <span
                            className={`relative inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-medium leading-none ${letterCls} ${
                              isToday ? "bg-white/10" : ""
                            } ${
                              isSelected
                                ? "after:absolute after:-bottom-1 after:left-1/2 after:h-[2px] after:w-2.5 after:-translate-x-1/2 after:rounded-full after:bg-white/80"
                                : ""
                            }`}
                          >
                            {d.day[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {/* Faint baseline */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-6 h-px bg-white/8" />
                </div>

                {/* Selected-day summary with status accent */}
                <div className="flex items-stretch gap-2 pt-1">
                  <span
                    className={`w-[2px] rounded-full ${
                      selectedDay?.status === "meditated"
                        ? "bg-success/70"
                        : selectedDay?.status === "skipped"
                          ? "bg-destructive/60"
                          : "bg-white/15"
                    }`}
                  />
                  <p className="flex-1 text-[11px] leading-snug text-white/70 tabular-nums">
                    {selectedSummary ?? "Tap a day to see details"}
                  </p>
                </div>

                {/* Stat strip (acts as TrendPulsePopover trigger) */}
                <TrendPulsePopover
                  trend={trend}
                  relationships={relationships}
                  insights={insights}
                  label="Meditation"
                >
                  <div className="grid grid-cols-4 gap-2 border-t border-white/5 pt-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-white/45">Sessions</span>
                      <span className="text-xs font-medium text-white/95 tabular-nums">{meditatedCount}/7</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-white/45">Total</span>
                      <span className="text-xs font-medium text-white/95 tabular-nums">{totalMinutes}m</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-white/45">Avg</span>
                      <span className="text-xs font-medium text-white/95 tabular-nums">
                        {avgMinutes != null ? `${avgMinutes}m` : ","}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-white/45">Best</span>
                      <span className="text-xs font-medium text-white/95 tabular-nums">
                        {bestRow ? `${bestRow.day} ${maxMinutes}m` : ","}
                      </span>
                    </div>
                  </div>
                </TrendPulsePopover>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.article>
      </div>
    </div>
  );
});