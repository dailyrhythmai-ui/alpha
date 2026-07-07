import { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  HeartPulse,
  Droplets,
  UtensilsCrossed,
  Activity,
  Smile,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { currentWeekIsosInZone, shiftIsoDate, todayIsoInZone } from "@/lib/local-date";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import {
  selectWellnessDaily,
  classifyDailyTotal,
  type WellnessEmptyReason,
  type WellnessDailyRow,
  type WellnessDay,
  type WellnessMetricKey,
  type WellnessTrend,
} from "../wellness";
import { WellnessSubCard } from "./WellnessSubCard";
import type { SectionTrendSummary } from "../curate.section";
import { ExplainPanel } from "./ExplainPanel";
import { indexInsightsByResultId, insightForRow } from "../insightLinks";
import {
  deriveWindowTrend,
  type WellnessWindowDay,
  type WellnessWindowResponse,
} from "@/features/wellbeing";
import type { WellnessQuantSummary } from "./WellnessSubCard";
import { usePillarDailySeries } from "@/features/wellbeing/analytics/usePillarDailySeries";
import { ProfileNeededBanner } from "@/features/wellbeing/components/ProfileNeededBanner";

const METRICS: Array<{ key: WellnessMetricKey; title: string; icon: typeof Droplets }> = [
  { key: "hydration", title: "Hydration", icon: Droplets },
  { key: "nutrition", title: "Nutrition", icon: UtensilsCrossed },
  { key: "activity", title: "Activity", icon: Activity },
  { key: "mood", title: "Mood", icon: Smile },
];

const CANONICAL_BY_METRIC: Record<WellnessMetricKey, string> = {
  hydration: "wellness.hydration",
  nutrition: "wellness.nutrition",
  activity: "wellness.activity",
  mood: "wellness.mood",
};

/**
 * Build the quantitative summary (avg + target + on-target days) the sub-card
 * renders under the rating chips. Returns null for streams without raw data
 * (mood doesn't have a quantitative twin) and when nothing was logged.
 */
function buildQuantSummary(
  metric: WellnessMetricKey,
  window: WellnessWindowResponse | null | undefined,
): WellnessQuantSummary | null {
  if (!window || metric === "mood") return null;
  const field =
    metric === "hydration" ? "glasses" : metric === "nutrition" ? "foodKcal" : "activityKcal";
  const avg = window.averages?.[field] ?? null;
  const target = window.targets?.[field] ?? null;
  const hitDays = window.hit_target_days?.[field] ?? null;
  // Count days where the user logged anything for THIS stream — not the
  // global "any wellbeing log" denominator.
  const loggedDays = window.series.reduce(
    (acc, day) => acc + (typeof day.totals?.[field] === "number" ? 1 : 0),
    0,
  );
  if (avg === null && loggedDays === 0) return null;
  return {
    metric,
    unit: metric === "hydration" ? "glasses" : "kcal",
    avg,
    target,
    hitDays,
    loggedDays,
    targetMode: metric === "nutrition" ? "within" : "atOrAbove",
  };
}

function buildWellnessTrend(
  results: AnalyticsResultRow[],
  canonicalKey: string,
): SectionTrendSummary {
  const trends = results
    .filter((r) => r.canonical_key === canonicalKey && r.result_type === "trend")
    .sort((a, b) => b.computed_at.localeCompare(a.computed_at));
  if (trends.length === 0) {
    return {
      current: null,
      previous: null,
      direction: "insufficient_data",
      detail_text: null,
      source: null,
    };
  }
  const head = trends[0];
  const headMean =
    typeof head.value_numeric === "number" ? head.value_numeric : (head.value_json?.mean ?? null);
  const current = typeof headMean === "number" ? Math.round(headMean * 100) : null;
  const prevRow = trends.find((r) => r.window_end < head.window_start) ?? null;
  const prevMean = prevRow
    ? typeof prevRow.value_numeric === "number"
      ? prevRow.value_numeric
      : (prevRow.value_json?.mean ?? null)
    : null;
  const previous = typeof prevMean === "number" ? Math.round(prevMean * 100) : null;
  const dir = (head.direction as SectionTrendSummary["direction"]) ?? "flat";
  return {
    current,
    previous,
    direction: dir,
    detail_text: head.value_text ?? null,
    source: head,
  };
}

function pickRelationships(
  results: AnalyticsResultRow[],
  canonicalKey: string,
): AnalyticsResultRow[] {
  return results.filter(
    (r) =>
      r.result_type === "relationship" &&
      (r.canonical_key === canonicalKey ||
        (r.canonical_key != null && r.canonical_key.startsWith(`${canonicalKey}.`))),
  );
}

function trendIcon(t: WellnessTrend) {
  if (t === "up") return <TrendingUp className="h-3 w-3 text-success" />;
  if (t === "down") return <TrendingDown className="h-3 w-3 text-destructive" />;
  return <Minus className="h-3 w-3 text-white/60" />;
}

function trendLabel(t: WellnessTrend): string {
  switch (t) {
    case "up":
      return "trending up";
    case "down":
      return "trending down";
    case "flat":
      return "holding steady";
    default:
      return "not enough data yet";
  }
}

const BREAKDOWN_LABELS: Record<keyof WellnessWindowDay["breakdown"], string> = {
  hydration: "hydration",
  calories: "nutrition",
  activity: "activity",
  mood: "mood",
};

type ScoreBucket = "great" | "solid" | "light" | "low" | "none";

function bucketForScore(score: number | null | undefined): ScoreBucket {
  if (typeof score !== "number") return "none";
  if (score >= 75) return "great";
  if (score >= 55) return "solid";
  if (score >= 35) return "light";
  return "low";
}

function bucketLabel(b: ScoreBucket): string {
  switch (b) {
    case "great":
      return "great day";
    case "solid":
      return "solid day";
    case "light":
      return "light day";
    case "low":
      return "low day";
    default:
      return "no logs";
  }
}

function bucketTone(b: ScoreBucket): { bar: string; text: string; chip: string } {
  switch (b) {
    case "great":
      return {
        bar: "bg-success",
        text: "text-white",
        chip: "border-white/15 bg-white/10 text-white",
      };
    case "solid":
      return {
        bar: "bg-success/70",
        text: "text-white",
        chip: "border-white/15 bg-white/10 text-white/90",
      };
    case "light":
      return {
        bar: "bg-warning",
        text: "text-white/85",
        chip: "border-white/10 bg-white/[0.07] text-white/80",
      };
    case "low":
      return {
        bar: "bg-destructive/80",
        text: "text-white/70",
        chip: "border-white/10 bg-white/[0.05] text-white/70",
      };
    default:
      return {
        bar: "bg-white/15",
        text: "text-white/40",
        chip: "border-white/10 bg-white/5 text-white/60",
      };
  }
}

type BreakdownKey = keyof WellnessWindowDay["breakdown"];

function nonNullBreakdown(
  breakdown: WellnessWindowDay["breakdown"],
): Array<[BreakdownKey, number]> {
  return (Object.entries(breakdown) as Array<[BreakdownKey, number | null]>).filter(
    (e): e is [BreakdownKey, number] => typeof e[1] === "number",
  );
}

function strongestWeakest(series: WellnessWindowDay[]): {
  strongest: { metric: BreakdownKey; mean: number } | null;
  weakest: { metric: BreakdownKey; mean: number } | null;
} {
  const keys: BreakdownKey[] = ["hydration", "calories", "activity", "mood"];
  const means: Array<{ metric: BreakdownKey; mean: number }> = [];
  for (const k of keys) {
    const vals = series
      .map((d) => d.breakdown[k])
      .filter((v): v is number => typeof v === "number");
    if (vals.length === 0) continue;
    means.push({ metric: k, mean: vals.reduce((a, b) => a + b, 0) / vals.length });
  }
  if (means.length === 0) return { strongest: null, weakest: null };
  const sorted = [...means].sort((a, b) => b.mean - a.mean);
  return { strongest: sorted[0], weakest: sorted[sorted.length - 1] };
}

function formatWeekdayShort(iso: string): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short" });
}

function formatDayHeading(iso: string): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

interface WeekStats {
  avg: number;
  best: { day: WellnessWindowDay & { wellnessScore: number } } | null;
  strongest: { metric: BreakdownKey; mean: number } | null;
  weakest: { metric: BreakdownKey; mean: number } | null;
}

function computeWeekStats(series: WellnessWindowDay[]): WeekStats | null {
  const scored = series.filter(
    (s): s is WellnessWindowDay & { wellnessScore: number } => typeof s.wellnessScore === "number",
  );
  if (scored.length === 0) return null;
  const avg = Math.round(scored.reduce((acc, s) => acc + s.wellnessScore, 0) / scored.length);
  const best = [...scored].sort((a, b) => b.wellnessScore - a.wellnessScore)[0] ?? null;
  const { strongest, weakest } = strongestWeakest(series);
  return { avg, best: best ? { day: best } : null, strongest, weakest };
}

function loggedCountLabel(day: WellnessWindowDay): string {
  const entries = nonNullBreakdown(day.breakdown);
  if (entries.length === 0) return "No logs";
  return `${entries.length}/4 metrics logged`;
}

const METRIC_ICONS: Record<BreakdownKey, typeof Droplets> = {
  hydration: Droplets,
  calories: UtensilsCrossed,
  activity: Activity,
  mood: Smile,
};

function MetricDot({ metric, value }: { metric: BreakdownKey; value: number | null }) {
  const Icon = METRIC_ICONS[metric];
  const has = typeof value === "number";
  const bucket = bucketForScore(value);
  const tone = bucketTone(bucket);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
        has ? tone.chip : "border-white/10 bg-white/5 text-white/40",
      )}
      title={`${BREAKDOWN_LABELS[metric]}: ${has ? value : "no log"}`}
    >
      <Icon className="h-2.5 w-2.5" />
      {has ? value : ","}
    </span>
  );
}

/**
 * Compute a 7-day centered moving average over the scored points only.
 * Returns one entry per series index; null when the centered window has
 * fewer than 3 scored entries (avoids fabricating a trend on sparse data).
 */
function movingAverage(series: WellnessWindowDay[], window = 7): Array<number | null> {
  const half = Math.floor(window / 2);
  return series.map((_, i) => {
    const lo = Math.max(0, i - half);
    const hi = Math.min(series.length - 1, i + half);
    const slice = series
      .slice(lo, hi + 1)
      .map((d) => d.wellnessScore)
      .filter((v): v is number => typeof v === "number");
    if (slice.length < 3) return null;
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

function WellnessChart({
  series,
  average,
}: {
  series: WellnessWindowDay[];
  average: number | null;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Logical viewBox — preserveAspectRatio="none" stretches it to the wrapper.
  const width = 320;
  const height = 140;
  const padLeft = 22;
  const padRight = 8;
  const padTop = 6;
  const padBottom = 16;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (i: number) =>
    series.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (i * plotW) / (series.length - 1);
  const yFor = (v: number) => padTop + plotH - (v / 100) * plotH;

  const points = series.map((day, i) => {
    const v = typeof day.wellnessScore === "number" ? day.wellnessScore : null;
    return { x: xFor(i), y: v == null ? null : yFor(v), v, day, i };
  });

  // Break the polyline at null days — each contiguous scored run is its own path.
  const segments: Array<Array<{ x: number; y: number; v: number; day: WellnessWindowDay }>> = [];
  let current: typeof segments[number] = [];
  for (const p of points) {
    if (p.y == null || p.v == null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push({ x: p.x, y: p.y, v: p.v, day: p.day });
    }
  }
  if (current.length) segments.push(current);

  const ma = movingAverage(series, 7);
  const maPoints = ma
    .map((v, i) => (v == null ? null : { x: xFor(i), y: yFor(v) }))
    .filter((p): p is { x: number; y: number } => p != null);
  const maPath = maPoints.length
    ? maPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
    : "";

  const avgY = average != null ? yFor(average) : null;

  // x-axis tick labels.
  // ≤7 points → one weekday letter per day (Mon..Sun), so the 7d range reads
  // as a clean week axis. Longer slices keep first/mid/last "D MMM" labels.
  const dowShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdayFor = (iso: string): string => {
    const [yy, mm, dd] = iso.split("-").map((s) => Number.parseInt(s, 10));
    if (!yy || !mm || !dd) return "";
    const dt = new Date(Date.UTC(yy, mm - 1, dd));
    return dowShort[dt.getUTCDay()] ?? "";
  };
  const labels = series.length
    ? series.length <= 7
      ? series.map((d, i) => ({ i, text: weekdayFor(d.log_date) }))
      : [
          { i: 0, text: formatShortDate(series[0].log_date) },
          ...(series.length > 2
            ? [
                {
                  i: Math.floor((series.length - 1) / 2),
                  text: formatShortDate(series[Math.floor((series.length - 1) / 2)].log_date),
                },
              ]
            : []),
          { i: series.length - 1, text: formatShortDate(series[series.length - 1].log_date) },
        ]
    : [];

  const selectedDay = selected != null ? series[selected] : null;
  const selectedBreakdown = selectedDay
    ? nonNullBreakdown(selectedDay.breakdown)
    : [];

  const handleTap = (clientX: number) => {
    const el = wrapRef.current;
    if (!el || series.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (series.length - 1));
    // Toggle: tapping the same day unpins; tapping another day switches.
    setSelected((prev) => (prev === idx ? null : idx));
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={wrapRef}
        className="relative"
        onPointerDown={(e) => handleTap(e.clientX)}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="block h-36 w-full touch-none"
          role="img"
          aria-label="Wellness score over time"
        >
          <defs>
            <linearGradient id="wellness-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="hsl(220 80% 60%)" />
              <stop offset="100%" stopColor="hsl(28 90% 60%)" />
            </linearGradient>
          </defs>

          {/* gridlines + y-axis numeric labels */}
          {[0, 25, 50, 75, 100].map((g) => {
            const y = yFor(g);
            return (
              <g key={g}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray={g === 0 || g === 100 ? undefined : "2 3"}
                />
                <text
                  x={padLeft - 4}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-white/35"
                  style={{ fontSize: "8px", fontVariantNumeric: "tabular-nums" }}
                >
                  {g}
                </text>
              </g>
            );
          })}

          {/* average reference line */}
          {avgY != null && (
            <g>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={avgY}
                y2={avgY}
                stroke="hsl(28 90% 60%)"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.55}
              />
              <text
                x={width - padRight - 2}
                y={avgY - 2}
                textAnchor="end"
                className="fill-white/60"
                style={{ fontSize: "8px", fontVariantNumeric: "tabular-nums" }}
              >
                avg {Math.round(average!)}
              </text>
            </g>
          )}

          {/* segmented raw-score line (no interpolation across gaps) */}
          {segments.map((seg, si) => {
            if (seg.length === 1) return null;
            const d = seg
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(" ");
            return (
              <path
                key={si}
                d={d}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth={1}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}

          {/* 7-day moving average, the actual trend line */}
          {maPath && (
            <path
              d={maPath}
              fill="none"
              stroke="url(#wellness-line)"
              strokeWidth={2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* daily dots coloured by bucket */}
          {points.map((p) => {
            if (p.y == null || p.v == null) return null;
            const tone = bucketTone(bucketForScore(p.v));
            const isSel = selected === p.i;
            const fill =
              tone.bar.includes("success")
                ? "hsl(150 60% 55%)"
                : tone.bar.includes("warning")
                  ? "hsl(40 90% 60%)"
                  : tone.bar.includes("destructive")
                    ? "hsl(0 70% 60%)"
                    : "rgba(255,255,255,0.4)";
            return (
              <circle
                key={p.i}
                cx={p.x}
                cy={p.y}
                r={isSel ? 3.4 : 2.2}
                fill={fill}
                stroke={isSel ? "white" : "rgba(0,0,0,0.35)"}
                strokeWidth={isSel ? 1.2 : 0.6}
              />
            );
          })}

          {/* selected day vertical guide */}
          {selected != null && points[selected]?.y != null && (
            <line
              x1={points[selected].x}
              x2={points[selected].x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="rgba(255,255,255,0.25)"
              strokeDasharray="2 2"
            />
          )}

          {/* logged / not-logged strip below the plot */}
          {points.map((p) => {
            const cx = p.x;
            const cy = padTop + plotH + 6;
            const has = p.v != null;
            return (
              <circle
                key={`tick-${p.i}`}
                cx={cx}
                cy={cy}
                r={1.5}
                fill={has ? "rgba(255,255,255,0.55)" : "transparent"}
                stroke={has ? "transparent" : "rgba(255,255,255,0.2)"}
                strokeWidth={0.7}
              />
            );
          })}
        </svg>

      </div>

      <div className="flex justify-between px-1 text-[10px] font-medium uppercase tracking-wide text-white/45">
        {labels.map((l) => (
          <span key={l.i}>{l.text}</span>
        ))}
      </div>

      {/* Selected-day detail panel — inline so it can never clip out of the
          card the way the previous absolute-positioned chip did. */}
      <div className="mt-1 rounded-xl border border-white/10 bg-white/[0.06] p-3 text-white">
        {selectedDay ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold">
                {formatDayHeading(selectedDay.log_date)}
              </span>
              <span className="text-[11px] font-semibold tabular-nums">
                {typeof selectedDay.wellnessScore === "number"
                  ? `${selectedDay.wellnessScore} / 100`
                  : "No log"}
              </span>
            </div>
            {selectedBreakdown.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedBreakdown.map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] capitalize text-white/80 tabular-nums"
                  >
                    {k} {v}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-white/55">
                Nothing logged for this day yet.
              </p>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-white/55">
            Tap a day on the chart to see its breakdown.
          </p>
        )}
      </div>
    </div>
  );
}

export function WellnessScorePill({
  composite,
  trend,
  windowDays,
  wellnessWindow,
  insights,
  results,
}: {
  composite: number | null;
  trend: WellnessTrend;
  windowDays: number;
  wellnessWindow: WellnessWindowResponse | null;
  insights: AnalyticsInsight[];
  results: AnalyticsResultRow[];
}) {
  const [open, setOpen] = useState(false);

  const series = wellnessWindow?.series ?? [];
  const daysLogged = wellnessWindow?.days_logged ?? 0;
  const totalDays = wellnessWindow?.window_days ?? windowDays;

  // Range chips slice the loaded `series` (no extra network call). The
  // headline `composite` always reflects the page-level window; only the
  // chart + 3 tiles respond to the selected slice.
  const rangeOptions = useMemo(() => {
    // The 7d chip is always available (Mon→Sun current week) so users with
    // only a couple of logged days still get a real weekly axis. Wider
    // ranges only appear once the series is long enough to be meaningful.
    const opts = new Set<number>([7]);
    for (const d of [14, 30]) if (d <= series.length) opts.add(d);
    if (series.length > 30) opts.add(series.length);
    return Array.from(opts).sort((a, b) => a - b);
  }, [series.length]);
  const [sliceDays, setSliceDays] = useState<number | null>(null);
  const effectiveSlice =
    sliceDays && rangeOptions.includes(sliceDays)
      ? sliceDays
      : rangeOptions[rangeOptions.length - 1] ?? 7;
  // Build a full date skeleton for the selected slice and merge logged days
  // into it by log_date. Unlogged days stay { wellnessScore: null, … } so
  // the chart x-axis spans the whole week / window even when only a few
  // days have data.
  const slicedSeries = useMemo<WellnessWindowDay[]>(() => {
    const anchor = wellnessWindow?.log_date ?? todayIsoInZone();
    const tz = wellnessWindow?.timezone ?? null;
    let dates: string[];
    if (effectiveSlice === 7) {
      dates = currentWeekIsosInZone(tz);
    } else {
      dates = [];
      for (let i = effectiveSlice - 1; i >= 0; i--) {
        dates.push(shiftIsoDate(anchor, -i));
      }
    }
    const byDate = new Map(series.map((d) => [d.log_date, d] as const));
    return dates.map((iso) => {
      const found = byDate.get(iso);
      if (found) return found;
      return {
        log_date: iso,
        wellnessScore: null,
        breakdown: { hydration: null, calories: null, activity: null, mood: null },
      };
    });
  }, [series, effectiveSlice, wellnessWindow?.log_date, wellnessWindow?.timezone]);
  const sliceStats = useMemo(() => computeWeekStats(slicedSeries), [slicedSeries]);
  const sliceAvg = sliceStats?.avg ?? null;
  // Trend delta: avg of second half minus first half of the slice.
  const sliceDelta = useMemo(() => {
    const scored = slicedSeries.filter(
      (s): s is WellnessWindowDay & { wellnessScore: number } =>
        typeof s.wellnessScore === "number",
    );
    if (scored.length < 4) return null;
    const mid = Math.floor(scored.length / 2);
    const mean = (xs: typeof scored) =>
      xs.reduce((a, s) => a + s.wellnessScore, 0) / xs.length;
    return Math.round(mean(scored.slice(mid)) - mean(scored.slice(0, mid)));
  }, [slicedSeries]);

  // Pick the newest wellbeing_agent insight whose source result row references
  // the composite wellness signal (canonical_key === "wellness") or, failing
  // that, any section insight. Never invent prose.
  const compositeInsight = useMemo<AnalyticsInsight | null>(() => {
    if (!insights.length) return null;
    const idx = indexInsightsByResultId(insights);
    const compositeRow =
      results.find(
        (r) => r.canonical_key === "wellness" && r.result_type === "trend",
      ) ?? null;
    const matched = insightForRow(compositeRow, idx);
    if (matched) return matched;
    const sorted = [...insights].sort((a, b) =>
      (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at),
    );
    return sorted[0] ?? null;
  }, [insights, results]);
  const compositeRow = useMemo<AnalyticsResultRow | null>(
    () =>
      results.find(
        (r) => r.canonical_key === "wellness" && r.result_type === "trend",
      ) ?? null,
    [results],
  );

  const hasData = composite != null;
  const canExpand = hasData && series.length > 0;
  const subtitle = hasData
    ? `${daysLogged} of ${totalDays} logged`
    : "Log a wellbeing entry to see your score";

  return (
    <div className="rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(28,90%,55%)]">
      <div className="relative overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl">
        <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-agent-blue-mid/20 blur-3xl" />
        <div className="relative z-10">
          <button
            type="button"
            onClick={() => canExpand && setOpen((p) => !p)}
            disabled={!canExpand}
            aria-expanded={open}
            className="flex w-full items-center justify-between gap-3 p-5 text-left focus:outline-none disabled:cursor-default"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur-sm">
                <HeartPulse className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-semibold text-white">
                  Wellness Score
                </p>
                <p className="mt-0.5 truncate text-[11px] leading-snug text-white/75">
                  {subtitle}
                </p>
              </div>
            </div>
            <div className="flex flex-shrink-0 items-center gap-1.5 text-white">
              <div className="flex items-baseline gap-1">
                {hasData && trendIcon(trend)}
                <span className="text-4xl font-semibold tabular-nums leading-none text-white">
                  {hasData ? composite : ","}
                </span>
                {hasData && (
                  <span className="text-[11px] font-medium text-white/70">/100</span>
                )}
              </div>
              {canExpand && (
                <motion.span
                  animate={{ rotate: open ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="ml-1 text-white/60"
                >
                  <ChevronDown className="h-4 w-4" />
                </motion.span>
              )}
            </div>
          </button>

          <AnimatePresence>
            {open && canExpand && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-3 px-3 pb-4 sm:px-4">
                  {/* Range chips, slice the loaded series, no extra fetch */}
                  {rangeOptions.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      {rangeOptions.map((d) => {
                        const active = effectiveSlice === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setSliceDays(d)}
                            className={cn(
                              "rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition",
                              active
                                ? "bg-white/15 text-white"
                                : "bg-white/[0.04] text-white/55 hover:bg-white/10",
                            )}
                          >
                            {d}d
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {slicedSeries.length > 0 && (
                    <WellnessChart series={slicedSeries} average={sliceAvg} />
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-white/55">
                        Average
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums leading-none text-white">
                        {sliceAvg ?? ","}
                      </p>
                      <p className="mt-1 text-[10px] tabular-nums text-white/45">
                        {sliceDelta == null
                          ? `over ${effectiveSlice}d`
                          : `${sliceDelta > 0 ? "+" : ""}${sliceDelta} vs first half`}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-white/55">
                        Best day
                      </p>
                      <p className="mt-1 text-lg font-semibold leading-tight text-white">
                        {sliceStats?.best
                          ? formatShortDate(sliceStats.best.day.log_date)
                          : ","}
                      </p>
                      <p className="mt-1 text-[10px] tabular-nums text-white/45">
                        {sliceStats?.best
                          ? `${sliceStats.best.day.wellnessScore} / 100`
                          : "no data"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-white/55">
                        Focus on
                      </p>
                      <p className="mt-1 text-lg font-semibold capitalize leading-tight text-white">
                        {sliceStats?.weakest
                          ? BREAKDOWN_LABELS[sliceStats.weakest.metric as keyof typeof BREAKDOWN_LABELS]
                          : ","}
                      </p>
                      <p className="mt-1 text-[10px] tabular-nums text-white/45">
                        {sliceStats?.weakest
                          ? `${100 - Math.round(sliceStats.weakest.mean)} to 100`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {(compositeInsight || compositeRow) && (
                    <ExplainPanel
                      insight={compositeInsight}
                      result={compositeRow}
                      label="Wellness explanation"
                    />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export interface WellnessAnalyticsBlockProps {
  results: AnalyticsResultRow[];
  wellnessDaily: WellnessDailyRow[];
  daysCovered: number;
  windowDays: number;
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
  /** Wellbeing-agent insights for this section, newest first. */
  insights?: AnalyticsInsight[];
  /**
   * Rolling-window aggregate from `read_wellbeing_window` — same formula as
   * the Home Wellbeing card, averaged across the window. When null we fall
   * back to "no data" in the hero pill.
   */
  wellnessWindow?: WellnessWindowResponse | null;
  /** Selected window bounds (when navigating by week). */
  windowStart?: string;
  windowEnd?: string;
}

export function WellnessAnalyticsBlock({
  results,
  wellnessDaily,
  daysCovered,
  windowDays,
  isExpanded,
  onToggle,
  delay,
  wellnessWindow,
  insights,
  windowStart,
  windowEnd,
}: WellnessAnalyticsBlockProps) {
  const [openSub, setOpenSub] = useState<WellnessMetricKey | null>(null);
  const { data: pillarSeries } = usePillarDailySeries(windowDays, {
    windowStart,
    windowEnd,
  });

  const dailyByMetric = useMemo(() => {
    const acc = {} as Record<WellnessMetricKey, ReturnType<typeof selectWellnessDaily>>;
    // Build a fixed Mon→Sun skeleton for the current calendar week, in the
    // user's local day (sourced from wellnessWindow.log_date which respects
    // their timezone). Future days stay null (grey) so the user can see the
    // slots that will fill in later in the week.
    const dowShort = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const todayKey =
      wellnessWindow?.log_date ?? new Date().toISOString().slice(0, 10);
    const [ty, tm, td] = todayKey.split("-").map((s) => Number.parseInt(s, 10));
    const todayDt = new Date(Date.UTC(ty, (tm ?? 1) - 1, td ?? 1));
    // JS getUTCDay: 0=Sun..6=Sat. Convert to Mon=0..Sun=6.
    const monIndex = (todayDt.getUTCDay() + 6) % 7;
    const weekDates: Array<{ date: string; label: string }> = [];
    for (let i = 0; i < 7; i++) {
      const offset = i - monIndex;
      const dt = new Date(
        Date.UTC(ty, (tm ?? 1) - 1, (td ?? 1) + offset),
      );
      weekDates.push({ date: dt.toISOString().slice(0, 10), label: dowShort[i] });
    }
    const makeSkeleton = (): WellnessDay[] =>
      weekDates.map((d) => ({ date: d.date, status: null, label: d.label }));

    // Seed every pillar with the same Mon→Sun skeleton so all four strips
    // line up visually.
    acc.hydration = makeSkeleton();
    acc.nutrition = makeSkeleton();
    acc.activity = makeSkeleton();
    acc.mood = makeSkeleton();

    // Quantitative pillars: look up each week date in wellnessWindow.series
    // and classify against the day's target (or the latest window target).
    if (wellnessWindow?.series?.length) {
      const seriesByDate = new Map(
        wellnessWindow.series.map((d) => [d.log_date, d] as const),
      );
      const fieldByMetric: Record<
        Exclude<WellnessMetricKey, "mood">,
        "glasses" | "foodKcal" | "activityKcal"
      > = {
        hydration: "glasses",
        nutrition: "foodKcal",
        activity: "activityKcal",
      };
      (Object.keys(fieldByMetric) as Array<keyof typeof fieldByMetric>).forEach(
        (metric) => {
          const field = fieldByMetric[metric];
          acc[metric] = weekDates.map<WellnessDay>(({ date, label }) => {
            const day = seriesByDate.get(date);
            const total = day?.totals?.[field] ?? null;
            const target =
              day?.targets?.[field] ?? wellnessWindow.targets?.[field] ?? null;
            const status = classifyDailyTotal(
              metric,
              total,
              target,
              wellnessWindow.nutrition_goal ?? "maintain",
            );
            return { date, status, label };
          });
        },
      );
    }

    // Mood: derive per-day status from mood taps. Fall back to
    // selectWellnessDaily classifications if pillarSeries hasn't loaded yet.
    if (pillarSeries?.mood?.points) {
      const sums = new Map<string, { sum: number; n: number }>();
      for (const p of pillarSeries.mood.points) {
        const cur = sums.get(p.date) ?? { sum: 0, n: 0 };
        cur.sum += p.rank;
        cur.n += 1;
        sums.set(p.date, cur);
      }
      acc.mood = weekDates.map<WellnessDay>(({ date, label }) => {
        const s = sums.get(date);
        let status: WellnessDay["status"] = null;
        if (s && s.n > 0) {
          const avg = s.sum / s.n;
          status = avg >= 2.34 ? "good" : avg <= 1.66 ? "bad" : "okay";
        }
        return { date, status, label };
      });
    } else {
      const moodRows = selectWellnessDaily(wellnessDaily, "mood", 60);
      const byDate = new Map(moodRows.map((r) => [r.date, r.status] as const));
      acc.mood = weekDates.map<WellnessDay>(({ date, label }) => ({
        date,
        label,
        status: byDate.get(date) ?? null,
      }));
    }

    return acc;
  }, [wellnessDaily, pillarSeries, wellnessWindow]);

  // Detect "why is this tile empty" so the sub-card can show a friendly
  // prompt instead of a wall of grey dots + a red "Bad" rating.
  const emptyByMetric = useMemo(() => {
    const acc: Record<WellnessMetricKey, WellnessEmptyReason> = {
      hydration: null,
      nutrition: null,
      activity: null,
      mood: null,
    };
    const fieldByMetric: Record<Exclude<WellnessMetricKey, "mood">, "glasses" | "foodKcal" | "activityKcal"> = {
      hydration: "glasses",
      nutrition: "foodKcal",
      activity: "activityKcal",
    };
    (Object.keys(fieldByMetric) as Array<keyof typeof fieldByMetric>).forEach((metric) => {
      const field = fieldByMetric[metric];
      const target = wellnessWindow?.targets?.[field] ?? null;
      const loggedDays = wellnessWindow?.series.reduce(
        (n, d) => n + (typeof d.totals?.[field] === "number" && (d.totals?.[field] ?? 0) > 0 ? 1 : 0),
        0,
      ) ?? 0;
      if (metric === "nutrition" && target == null) {
        acc[metric] = "no_target";
      } else if (loggedDays === 0) {
        acc[metric] = "untracked";
      }
    });
    return acc;
  }, [wellnessWindow]);

  const trendByMetric = useMemo(() => {
    return METRICS.reduce<Record<WellnessMetricKey, SectionTrendSummary>>(
      (acc, m) => {
        acc[m.key] = buildWellnessTrend(results, CANONICAL_BY_METRIC[m.key]);
        return acc;
      },
      {} as Record<WellnessMetricKey, SectionTrendSummary>,
    );
  }, [results]);

  const relationshipsByMetric = useMemo(() => {
    return METRICS.reduce<Record<WellnessMetricKey, AnalyticsResultRow[]>>(
      (acc, m) => {
        acc[m.key] = pickRelationships(results, CANONICAL_BY_METRIC[m.key]);
        return acc;
      },
      {} as Record<WellnessMetricKey, AnalyticsResultRow[]>,
    );
  }, [results]);

  const quantByMetric = useMemo(() => {
    return METRICS.reduce<Record<WellnessMetricKey, WellnessQuantSummary | null>>(
      (acc, m) => {
        acc[m.key] = buildQuantSummary(m.key, wellnessWindow);
        return acc;
      },
      {} as Record<WellnessMetricKey, WellnessQuantSummary | null>,
    );
  }, [wellnessWindow]);

  // Hero pill — same formula as Home, averaged across the window.
  const heroComposite = wellnessWindow?.composite ?? null;
  const heroTrend: WellnessTrend = useMemo(() => {
    return deriveWindowTrend(wellnessWindow ?? null);
  }, [wellnessWindow]);
  // Mark `daysCovered` as intentionally unused without changing the public
  // prop shape (consumers still pass it for parity with other blocks).
  void daysCovered;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: delay ?? 0 }}
      className="rounded-2xl bg-card/80 p-[18px] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left focus:outline-none"
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-success" />
            <h2 className="text-sm font-semibold text-foreground">Wellness</h2>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Hydration, nutrition, activity and mood across the period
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
            <div className="flex flex-col gap-4 pt-4">
              <ProfileNeededBanner />
              <div
                className={cn(
                  "rounded-2xl bg-card/80 px-3 py-1 backdrop-blur-sm",
                )}
              >
                {METRICS.map((m) => (
                  <WellnessSubCard
                    key={m.key}
                    icon={m.icon}
                    title={m.title}
                    days={dailyByMetric[m.key]}
                    isOpen={openSub === m.key}
                    onToggle={() => setOpenSub((prev) => (prev === m.key ? null : m.key))}
                    trend={trendByMetric[m.key]}
                    relationships={relationshipsByMetric[m.key]}
                    insights={insights ?? []}
                    quant={quantByMetric[m.key]}
                    metric={m.key}
                    series={pillarSeries}
                    emptyReason={emptyByMetric[m.key]}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
