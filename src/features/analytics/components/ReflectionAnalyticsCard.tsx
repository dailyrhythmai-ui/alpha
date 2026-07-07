import { memo, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { NotebookPen, ChevronDown } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { TrendPulsePopover } from "./TrendPulsePopover";

export type ReflectionDailyRow = {
  log_date: string;
  has_reflection: boolean;
  snippet: string | null;
  mood: string | null;
};

interface Props {
  daily: ReflectionDailyRow[];
  trend: SectionTrendSummary;
  insights: AnalyticsInsight[];
  relationships: AnalyticsResultRow[];
  windowDays: number;
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
}

const MOOD_TONES: Record<string, string> = {
  good: "bg-success/10 text-success",
  great: "bg-success/10 text-success",
  okay: "bg-amber-500/10 text-amber-600",
  fine: "bg-amber-500/10 text-amber-600",
  bad: "bg-destructive/10 text-destructive",
  tough: "bg-destructive/10 text-destructive",
};

function moodTone(label: string): string {
  return MOOD_TONES[label.toLowerCase()] ?? "bg-muted/30 text-muted-foreground";
}

export const ReflectionAnalyticsCard = memo(function ReflectionAnalyticsCard({
  daily,
  trend,
  insights,
  relationships,
  windowDays,
  isExpanded,
  onToggle,
  delay = 0,
}: Props) {
  const completionCount = daily.filter((d) => d.has_reflection).length;
  const total = Math.max(windowDays, daily.length);
  const pct = total > 0 ? completionCount / total : 0;

  const sorted = useMemo(
    () => [...daily].sort((a, b) => b.log_date.localeCompare(a.log_date)),
    [daily],
  );

  let streak = 0;
  for (const r of sorted) {
    if (r.has_reflection) streak++;
    else break;
  }

  // Show every reflected day in the window — the count above ("X of Y days")
  // must match the visible list. Snippets keep `line-clamp-2` so long entries
  // don't blow out the card.
  const recent = sorted.filter((r) => r.has_reflection);

  const r = 16;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);

  const isEmpty = completionCount === 0;
  const factSummary = isEmpty
    ? "No reflections yet"
    : `Reflected ${completionCount} of ${total} day${total === 1 ? "" : "s"}${streak > 0 ? ` · ${streak}-day streak` : ""}`;

  const factLead = useMemo<string | null>(() => {
    if (isEmpty) return null;
    const moods = recent.map((r) => r.mood).filter((m): m is string => !!m);
    const moodPart = moods.length ? ` Recent mood: ${moods[0]}.` : "";
    return `You reflected on ${completionCount} of ${total} day${total === 1 ? "" : "s"} this week${streak > 0 ? ` (${streak}-day streak)` : ""}.${moodPart}`;
  }, [isEmpty, completionCount, total, streak, recent]);

  const emptyState = useMemo<string | null>(() => {
    if (isEmpty) return "Nothing reflected yet this week — capture a few evenings to unlock a trend read.";
    if (completionCount < 3) return `Only ${completionCount} reflection${completionCount === 1 ? "" : "s"} so far — keep going to unlock a written trend.`;
    return `Captured ${completionCount} reflections — not enough variation yet for a written trend.`;
  }, [isEmpty, completionCount]);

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
            <NotebookPen className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Reflection</h2>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Your reflection habits and what they reveal
          </p>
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
            <div className="flex flex-col gap-3 pt-3">
              <div className="flex items-center gap-3">
                <div className="relative h-10 w-10 shrink-0">
                  <svg viewBox="0 0 40 40" className="h-10 w-10 -rotate-90">
                    <circle
                      cx="20"
                      cy="20"
                      r={r}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="text-muted/40"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r={r}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                      className="text-primary transition-all duration-700"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-foreground">
                    {Math.round(pct * 100)}%
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-foreground">
                    {isEmpty ? "No reflections yet" : `${completionCount} of ${total} days`}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {streak > 0 ? `${streak} day streak` : `Last ${windowDays} days`}
                  </span>
                </div>
              </div>

              {isEmpty ? (
                <div className="rounded-xl bg-muted/10 p-3 text-center">
                  <p className="text-[10px] text-muted-foreground">
                    Start reflecting to build insight
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {recent.map((row) => (
                    <div key={row.log_date} className="flex items-start gap-2">
                      <p className="line-clamp-2 flex-1 text-[11px] text-muted-foreground">
                        {row.snippet ?? "Reflection logged"}
                      </p>
                      {row.mood ? (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${moodTone(row.mood)}`}
                        >
                          {row.mood}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              <TrendPulsePopover
                trend={trend}
                relationships={relationships}
                insights={insights}
                label="Reflection"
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
