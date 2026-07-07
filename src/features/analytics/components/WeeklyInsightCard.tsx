import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, TrendingDown, TrendingUp, Minus, Trophy, AlertCircle } from "lucide-react";
import type { AnalyticsInsight } from "../types";
import { sanitizeInsightText, formatInsightDate } from "../insightView";

type Metric = {
  label: string;
  value: string;
  target?: string | null;
  delta?: string | null;
  trend?: "up" | "down" | "flat" | null;
};

type Section = {
  kind: "agent" | "pillar";
  title: string;
  body: string;
  metrics?: Metric[];
};

type Recap = {
  headline?: string | null;
  sections?: Section[];
  wins?: string[];
  concerns?: string[];
  wellness_recap?: {
    avg_score?: number;
    delta_vs_prior?: number;
    good_days?: number;
    okay_days?: number;
    bad_days?: number;
  } | null;
};

function extractRecap(insight: AnalyticsInsight): Recap | null {
  const ev = (insight.evidence_json ?? null) as Record<string, unknown> | null;
  const raw = ev?.recap as unknown;
  if (!raw || typeof raw !== "object") return null;
  return raw as Recap;
}

// Canonical order for weekly recap sections. Unknown titles fall to the end
// (stable, in their original LLM order).
const WEEKLY_SECTION_ORDER: Record<string, number> = {
  wake: 10,
  "wake up": 10,
  work: 20,
  habit: 30,
  habits: 30,
  "wellness score": 40,
  wellbeing: 50,
  "well being": 50,
  // Mood is folded into Wellbeing — if the LLM ever emits a standalone "Mood"
  // section, pin it next to Wellbeing rather than dropping it at the end.
  mood: 51,
  hydration: 60,
  nutrition: 70,
  activity: 80,
  "wind down": 90,
  winddown: 90,
  meditation: 100,
  reflection: 110,
  sleep: 120,
};

function sectionOrder(title: string): number {
  const key = (title ?? "")
    .toLowerCase()
    .replace(/[._\-]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return WEEKLY_SECTION_ORDER[key] ?? 999;
}

function sortedSections(sections: Section[]): Section[] {
  return sections
    .map((s, i) => ({ s, i, o: sectionOrder(s.title) }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map((x) => x.s);
}

// NOTE: The previous `backfillWellnessScore()` helper synthesised a
// "Your wellness score averaged …" sentence from raw counts when the LLM
// omitted a Wellness Score section. The wellbeing-card contract forbids
// per-day narrative templates, so it has been removed. The dedicated
// Wellness Score block above already renders avg / delta / good-okay-bad
// counts from `wellness_recap` without inventing prose.

function TrendIcon({ trend }: { trend?: Metric["trend"] }) {
  if (trend === "up")
    return <TrendingUp className="h-3 w-3 text-success" aria-hidden="true" />;
  if (trend === "down")
    return <TrendingDown className="h-3 w-3 text-destructive" aria-hidden="true" />;
  if (trend === "flat")
    return <Minus className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />;
  return null;
}

function SectionBlock({ section, variant = "light" }: { section: Section; variant?: "light" | "dark" }) {
  const body = sanitizeInsightText(section.body);
  const isDark = variant === "dark";
  const tile = isDark ? "bg-white/5" : "bg-muted/40";
  const title = isDark ? "text-white/80" : "text-foreground";
  const tag = isDark ? "text-white/40" : "text-muted-foreground";
  const bodyText = isDark ? "text-white/70" : "text-foreground/80";
  const metricTile = isDark ? "bg-white/5" : "bg-background/60";
  const metricLabel = isDark ? "text-white/45" : "text-muted-foreground";
  const metricValue = isDark ? "text-white" : "text-foreground";
  const metricSub = isDark ? "text-white/40" : "text-muted-foreground/80";
  return (
    <div className={`rounded-xl ${tile} p-3`}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className={`text-[11px] font-semibold uppercase tracking-wider ${title}`}>
          {section.title}
        </p>
        <span className={`text-[9px] uppercase tracking-wider ${tag}`}>
          {section.kind === "agent" ? "Agent" : "Pillar"}
        </span>
      </div>
      {body ? (
        <p className={`text-[11px] leading-relaxed ${bodyText}`}>{body}</p>
      ) : null}
      {section.metrics && section.metrics.length > 0 ? (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {section.metrics.map((m, idx) => (
            <div
              key={`${m.label}-${idx}`}
              className={`rounded-lg ${metricTile} px-2 py-1.5`}
            >
              <p className={`text-[9px] uppercase tracking-wider ${metricLabel}`}>
                {sanitizeInsightText(m.label)}
              </p>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                <span className={`text-[12px] font-semibold tabular-nums ${metricValue}`}>
                  {sanitizeInsightText(m.value)}
                </span>
                <TrendIcon trend={m.trend ?? null} />
              </div>
              {m.target || m.delta ? (
                <p className={`mt-0.5 text-[9px] ${metricSub}`}>
                  {m.target ? `Target ${sanitizeInsightText(m.target)}` : ""}
                  {m.target && m.delta ? " · " : ""}
                  {m.delta ? sanitizeInsightText(m.delta) : ""}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Renders a rich weekly insight from `evidence_json.recap`. Falls back to the
 * plain title/summary/body if the recap payload is missing (older insights).
 */
export function WeeklyInsightCard({
  insight,
  variant = "light",
}: {
  insight: AnalyticsInsight;
  variant?: "light" | "dark";
}) {
  const recap = extractRecap(insight);
  const title = sanitizeInsightText(insight.title);
  const summary = sanitizeInsightText(insight.summary);
  const body = sanitizeInsightText(insight.body);
  const headline = sanitizeInsightText(recap?.headline ?? "") || title;

  const isDark = variant === "dark";
  const textTitle = isDark ? "text-white" : "text-foreground";
  const textBody = isDark ? "text-white/70" : "text-foreground/80";
  const textMuted = isDark ? "text-white/50" : "text-muted-foreground";

  const wr = recap?.wellness_recap ?? null;
  const sections = sortedSections(recap?.sections ?? []);
  const wins = recap?.wins ?? [];
  const concerns = recap?.concerns ?? [];

  return (
    <div className="space-y-3 rounded-xl border border-border/30 bg-card/60 p-3.5 backdrop-blur-md">
      <div>
        <p className={`text-xs font-semibold leading-snug ${textTitle}`}>{headline}</p>
        {summary ? (
          <p className={`mt-1 text-[11px] leading-relaxed ${textBody}`}>{summary}</p>
        ) : null}
      </div>

      {wr ? (
        <div className={`rounded-xl ${isDark ? "bg-white/5" : "bg-muted/40"} p-3`}>
          <p className={`text-[10px] font-medium uppercase tracking-wider ${textMuted}`}>
            Wellness Score
          </p>
          <div className="mt-1 flex items-end justify-between gap-2">
            <div>
              <span className={`text-2xl font-bold tabular-nums ${textTitle}`}>
                {typeof wr.avg_score === "number" ? Math.round(wr.avg_score) : "—"}
              </span>
              {typeof wr.delta_vs_prior === "number" ? (
                <span
                  className={`ml-2 text-[10px] font-semibold ${
                    wr.delta_vs_prior > 0
                      ? "text-success"
                      : wr.delta_vs_prior < 0
                        ? "text-destructive"
                        : textMuted
                  }`}
                >
                  {wr.delta_vs_prior > 0 ? "+" : ""}
                  {Math.round(wr.delta_vs_prior)} vs prior
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-success" />
                <span className={textMuted}>{wr.good_days ?? 0} good</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-chart-4" />
                <span className={textMuted}>{wr.okay_days ?? 0} okay</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-destructive" />
                <span className={textMuted}>{wr.bad_days ?? 0} bad</span>
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {sections.length > 0 ? (
        <div className="space-y-2">
          {sections.map((s, idx) => (
            <SectionBlock key={`${s.title}-${idx}`} section={s} variant={variant} />
          ))}
        </div>
      ) : body ? (
        <p className={`text-[11px] leading-relaxed ${textBody}`}>{body}</p>
      ) : null}

      {(wins.length > 0 || concerns.length > 0) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {wins.length > 0 ? (
            <div className={`rounded-xl ${isDark ? "bg-success/10" : "bg-success/10"} p-2.5`}>
              <div className="mb-1 flex items-center gap-1.5">
                <Trophy className="h-3 w-3 text-success" />
                <p className="text-[10px] font-semibold uppercase tracking-wider text-success">
                  Wins
                </p>
              </div>
              <ul className="space-y-0.5">
                {wins.map((w, i) => (
                  <li key={i} className={`text-[11px] leading-snug ${textBody}`}>
                    • {sanitizeInsightText(w)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {concerns.length > 0 ? (
            <div className={`rounded-xl ${isDark ? "bg-chart-4/10" : "bg-chart-4/10"} p-2.5`}>
              <div className="mb-1 flex items-center gap-1.5">
                <AlertCircle className="h-3 w-3 text-chart-4" />
                <p className="text-[10px] font-semibold uppercase tracking-wider text-chart-4">
                  Work on next week
                </p>
              </div>
              <ul className="space-y-0.5">
                {concerns.map((c, i) => (
                  <li key={i} className={`text-[11px] leading-snug ${textBody}`}>
                    • {sanitizeInsightText(c)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function formatWeekRange(start: string | null, end: string | null, fallback: string) {
  if (start && end) return `${formatInsightDate(start)} → ${formatInsightDate(end)}`;
  if (end) return formatInsightDate(end);
  return formatInsightDate(fallback);
}

/** Collapsible row for the Past Insights archive. */
export function WeeklyInsightRow({ insight }: { insight: AnalyticsInsight }) {
  const [open, setOpen] = useState(false);
  const range = formatWeekRange(insight.window_start, insight.window_end, insight.created_at);
  const title = sanitizeInsightText(insight.title);
  return (
    <div className="rounded-xl bg-muted/30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
            {range}
          </p>
          <p className="truncate text-[12px] font-medium text-foreground">{title}</p>
        </div>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground/60" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/40 px-3 pb-3 pt-2">
              <WeeklyInsightCard insight={insight} variant="light" />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}