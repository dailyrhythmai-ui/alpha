import { useMemo, useState } from "react";
import type { PillarEvent } from "./usePillarDailySeries";
import { browserTimezone, todayIsoInZone } from "@/lib/local-date";

type Tone = "hydration" | "nutrition" | "activity";

interface Props {
  events: PillarEvent[];
  /** Chronological day list — last entry = today. */
  dates: string[];
  unit: "glasses" | "kcal";
  todayTotal: number;
  target: number | null;
  /** Kept for API compatibility — timeline dots are now neutral grey. */
  tone: Tone;
}

// Neutral palette — the timeline shows *what was logged when*, not a
// quality judgement, so the dots never go green/amber/red. Quality
// colour-coding lives on the Mon–Sun day strip above.
const DOT_FILL = "fill-muted-foreground/70";
const DOT_BG = "bg-muted-foreground/70";

type SizeBucket = "s" | "m" | "l";
const BUCKET_RADIUS: Record<SizeBucket, number> = { s: 3, m: 5, l: 7 };

function formatHM(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatAmount(value: number, unit: "glasses" | "kcal"): string {
  if (unit === "kcal") return `${Math.round(value)}`;
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

/**
 * Today-only event timeline shared by hydration / nutrition / activity.
 * Each log entry renders as a grey dot in one of three sizes
 * (small / medium / large) based on its amount; tap a dot to see the
 * exact value (mobile-friendly, no hover required).
 */
export function PillarTimeline({ events, dates, unit, todayTotal, target }: Props) {
  const [selected, setSelected] = useState<number | null>(null);

  // Resolve which day's logs to plot. The timeline always meant "today's
  // logs by hour", but `dates` is the analytics window (e.g. Mon–Sun), so
  // the last entry is rarely the real today. Prefer the actual local
  // today when it falls inside the window; otherwise focus on the latest
  // day in the window that has any events; otherwise fall back to the
  // last date so the empty state still shows.
  const focusIso = useMemo(() => {
    if (dates.length === 0) return null;
    const realToday = todayIsoInZone(browserTimezone());
    if (dates.includes(realToday)) return realToday;
    const dateSet = new Set(dates);
    let latest: string | null = null;
    for (const e of events) {
      if (!dateSet.has(e.date)) continue;
      if (!latest || e.date > latest) latest = e.date;
    }
    return latest ?? dates[dates.length - 1];
  }, [dates, events]);
  const isRealToday = focusIso === todayIsoInZone(browserTimezone());
  const focusLabel = (() => {
    if (!focusIso) return "Today";
    if (isRealToday) return "Today";
    const [y, m, d] = focusIso.split("-").map(Number);
    const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
    return dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  })();

  const todayEvents = useMemo(() => {
    if (!focusIso) return [];
    return events
      .filter((e) => e.date === focusIso)
      .map((e) => {
        const d = new Date(e.at);
        const valid = !Number.isNaN(d.getTime());
        const hours = valid ? d.getHours() + d.getMinutes() / 60 : 12;
        return { amount: e.amount, hours, at: valid ? d : null };
      })
      .sort((a, b) => a.hours - b.hours);
  }, [events, focusIso]);

  const maxAmount = useMemo(() => {
    let m = 0;
    for (const e of todayEvents) if (e.amount > m) m = e.amount;
    return m;
  }, [todayEvents]);

  const HOUR_START = 6;
  const HOUR_END = 24;
  const width = 320;
  const height = 64;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 18;
  const padBottom = 18;
  const plotW = width - padLeft - padRight;
  const axisY = padTop + (height - padTop - padBottom) / 2;

  const xFor = (h: number) => {
    const clamped = Math.max(HOUR_START, Math.min(HOUR_END, h));
    return padLeft + ((clamped - HOUR_START) / (HOUR_END - HOUR_START)) * plotW;
  };

  // Three fixed size buckets so the visual maps cleanly to the
  // small/medium/large legend below. Prefer target-based thresholds
  // (a "small" log is consistent across days); fall back to the day's
  // own max only when no target exists.
  const bucketFor = (amount: number): SizeBucket => {
    if (target && target > 0) {
      const ratio = amount / target;
      if (ratio < 0.15) return "s";
      if (ratio < 0.4) return "m";
      return "l";
    }
    if (maxAmount <= 0) return "m";
    const ratio = amount / maxAmount;
    if (ratio < 0.4) return "s";
    if (ratio < 0.8) return "m";
    return "l";
  };
  const radiusFor = (amount: number) => BUCKET_RADIUS[bucketFor(amount)];

  const hourTicks = [6, 9, 12, 15, 18, 21, 24];
  const tickLabel = (h: number) => {
    if (h === 24) return "12a";
    if (h === 12) return "12p";
    return h < 12 ? `${h}a` : `${h - 12}p`;
  };

  const lastEvent = todayEvents[todayEvents.length - 1] ?? null;
  const totalLabel =
    target != null
      ? `${formatAmount(todayTotal, unit)} / ${formatAmount(target, unit)} ${unit}`
      : `${formatAmount(todayTotal, unit)} ${unit}`;
  const caption =
    todayEvents.length === 0
      ? isRealToday
        ? "No logs yet today"
        : "No logs on this day"
      : `${todayEvents.length} log${todayEvents.length === 1 ? "" : "s"}${
          lastEvent?.at ? ` · last at ${formatHM(lastEvent.at)}` : ""
        } · ${totalLabel}`;

  const selectedEvent = selected != null ? todayEvents[selected] : null;

  return (
    <div className="flex flex-col gap-2" onClick={() => setSelected(null)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground">{focusLabel}</span>
        <span className="text-[10px] tabular-nums text-muted-foreground">{caption}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block h-16 w-full"
        role="img"
        aria-label="Today's log entries by hour"
      >
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={axisY}
          y2={axisY}
          className="stroke-muted-foreground"
          strokeOpacity={0.25}
        />

        {hourTicks.map((h) => (
          <g key={h}>
            <line
              x1={xFor(h)}
              x2={xFor(h)}
              y1={axisY - 3}
              y2={axisY + 3}
              className="stroke-muted-foreground"
              strokeOpacity={0.3}
            />
            <text
              x={xFor(h)}
              y={height - 4}
              textAnchor="middle"
              className="fill-muted-foreground"
              style={{ fontSize: "8px" }}
            >
              {tickLabel(h)}
            </text>
          </g>
        ))}

        {todayEvents.map((e, i) => (
          <circle
            key={i}
            cx={xFor(e.hours)}
            cy={axisY}
            r={radiusFor(e.amount)}
            className={`${DOT_FILL} cursor-pointer`}
            stroke="hsl(var(--background))"
            strokeWidth={1.5}
            onClick={(ev) => {
              ev.stopPropagation();
              setSelected((cur) => (cur === i ? null : i));
            }}
          />
        ))}
      </svg>

      <div className="flex items-center justify-between gap-2 text-[9px] text-muted-foreground min-h-[14px]">
        {selectedEvent ? (
          <span className="tabular-nums text-foreground">
            {formatAmount(selectedEvent.amount, unit)} {unit}
            {selectedEvent.at ? ` · ${formatHM(selectedEvent.at)}` : ""}
          </span>
        ) : (
          <span>tap a dot for details</span>
        )}
        {todayEvents.length > 0 && !selectedEvent && (
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span
                className={`inline-block rounded-full ${DOT_BG}`}
                style={{ width: "6px", height: "6px" }}
              />
              Small
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className={`inline-block rounded-full ${DOT_BG}`}
                style={{ width: "10px", height: "10px" }}
              />
              Medium
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className={`inline-block rounded-full ${DOT_BG}`}
                style={{ width: "14px", height: "14px" }}
              />
              Large
            </span>
          </span>
        )}
      </div>
    </div>
  );
}