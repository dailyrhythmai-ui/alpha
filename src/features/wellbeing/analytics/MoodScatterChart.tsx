import { useMemo, useState } from "react";
import type { MoodPoint, MoodRank } from "./usePillarDailySeries";

interface Props {
  points: MoodPoint[];
  /** Chronological day list spanning the window — last entry = today. */
  dates: string[];
}

// Tailwind utility classes — these resolve through the design-token pipeline
// (oklch tokens), unlike raw `hsl(var(--…))` strings which render as black
// when the token isn't a bare HSL triplet.
const RANK_FILL_CLASS: Record<MoodRank, string> = {
  3: "fill-success",
  2: "fill-amber-400",
  1: "fill-destructive",
};
const RANK_LABEL: Record<MoodRank, string> = { 3: "good", 2: "okay", 1: "bad" };

function formatHM(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Today's mood timeline — a single horizontal hour axis (6 → 24) with one
 * coloured dot per check-in, placed at the hour it was logged. Lets the
 * user see intra-day mood fluctuation at a glance. The weekly view lives
 * above this component (the day-dot strip on the sub-card itself).
 *
 * Export name kept as `MoodScatterChart` so callers don't need to change.
 */
export function MoodScatterChart({ points, dates }: Props) {
  const todayIso = dates.length > 0 ? dates[dates.length - 1] : null;
  const [selected, setSelected] = useState<number | null>(null);

  const todayBuckets = useMemo(() => {
    if (!todayIso) return [];
    // Group check-ins by rank + 15-minute slot so a user logging the same
    // mood multiple times in a short window stacks into one larger dot.
    const raw = points
      .filter((p) => p.date === todayIso)
      .map((p) => {
        const d = new Date(p.at);
        const valid = !Number.isNaN(d.getTime());
        const hours = valid ? d.getHours() + d.getMinutes() / 60 : 12;
        return { rank: p.rank, hours, at: valid ? d : null };
      });
    const map = new Map<string, { rank: MoodRank; hours: number; at: Date | null; count: number }>();
    for (const p of raw) {
      const slot = Math.round(p.hours * 4); // 15-minute buckets
      const key = `${p.rank}:${slot}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        // Keep the latest timestamp as the bucket's representative time.
        if (p.at && (!existing.at || p.at > existing.at)) {
          existing.at = p.at;
          existing.hours = p.hours;
        }
      } else {
        map.set(key, { rank: p.rank, hours: p.hours, at: p.at, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.hours - b.hours);
  }, [points, todayIso]);

  const maxCount = useMemo(() => {
    let m = 0;
    for (const b of todayBuckets) if (b.count > m) m = b.count;
    return m;
  }, [todayBuckets]);

  const showSizeLegend = maxCount > 1;

  const radiusFor = (count: number) => {
    if (maxCount <= 1) return 4;
    const t = Math.max(0, Math.min(1, (count - 1) / (maxCount - 1)));
    return 3 + t * 4;
  };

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

  const hourTicks = [6, 9, 12, 15, 18, 21, 24];
  const tickLabel = (h: number) => {
    if (h === 24) return "12a";
    if (h === 12) return "12p";
    return h < 12 ? `${h}a` : `${h - 12}p`;
  };

  const totalCheckins = todayBuckets.reduce((s, b) => s + b.count, 0);
  const lastPoint = todayBuckets[todayBuckets.length - 1] ?? null;
  const caption =
    totalCheckins === 0
      ? "No check-ins yet today"
      : `${totalCheckins} check-in${totalCheckins === 1 ? "" : "s"}${
          lastPoint?.at ? ` · last at ${formatHM(lastPoint.at)}` : ""
        }`;

  const selectedBucket = selected != null ? todayBuckets[selected] : null;

  return (
    <div className="flex flex-col gap-2" onClick={() => setSelected(null)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground">Today</span>
        <span className="text-[10px] tabular-nums text-muted-foreground">{caption}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block h-16 w-full"
        role="img"
        aria-label="Today's mood check-ins by hour"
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

        {todayBuckets.map((b, i) => (
          <circle
            key={i}
            cx={xFor(b.hours)}
            cy={axisY}
            r={radiusFor(b.count)}
            className={`${RANK_FILL_CLASS[b.rank]} cursor-pointer`}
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
        {selectedBucket ? (
          <span className="tabular-nums text-foreground">
            {RANK_LABEL[selectedBucket.rank]}
            {selectedBucket.at ? ` · ${formatHM(selectedBucket.at)}` : ""}
            {selectedBucket.count > 1 ? ` · ${selectedBucket.count} logs` : ""}
          </span>
        ) : (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-success" />
              good
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
              okay
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-destructive" />
              bad
            </span>
          </div>
        )}
        {showSizeLegend && !selectedBucket && (
          <span className="inline-flex items-center gap-2 tabular-nums">
            {(() => {
              const large = maxCount;
              const mid = Math.max(2, Math.ceil(maxCount / 2));
              const samples = Array.from(new Set([1, mid, large])).sort((a, b) => a - b);
              return samples.map((v) => (
                <span key={v} className="inline-flex items-center gap-1">
                  <span
                    className="inline-block rounded-full bg-muted-foreground/60"
                    style={{ width: `${radiusFor(v) * 2}px`, height: `${radiusFor(v) * 2}px` }}
                  />
                  {v}
                </span>
              ));
            })()}
            <span>logs</span>
          </span>
        )}
      </div>
    </div>
  );
}
