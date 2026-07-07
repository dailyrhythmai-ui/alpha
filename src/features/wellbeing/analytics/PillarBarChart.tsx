import { useMemo } from "react";
import type { DailyPoint } from "./usePillarDailySeries";

interface Props {
  points: DailyPoint[];
  target: number | null;
  unit: "glasses" | "kcal";
  /** atOrAbove (hydration/activity) = bar good when ≥ target.
   *  within (nutrition) = good when within ±tolerance of target. */
  mode?: "atOrAbove" | "within";
  /** Tolerance for "within" mode as fraction of target (default 15%). */
  tolerance?: number;
}

function formatValue(v: number, unit: "glasses" | "kcal"): string {
  if (unit === "glasses") return Number.isInteger(v) ? `${v}` : v.toFixed(1);
  return `${Math.round(v)}`;
}

function shortDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ["S", "M", "T", "W", "T", "F", "S"][dt.getUTCDay()];
}

export function PillarBarChart({
  points,
  target,
  unit,
  mode = "atOrAbove",
  tolerance = 0.15,
}: Props) {
  // Cap visual density at 30 bars; if longer, aggregate to weekly averages.
  const display = useMemo(() => {
    if (points.length <= 30) return points;
    const out: DailyPoint[] = [];
    for (let i = 0; i < points.length; i += 7) {
      const slice = points.slice(i, i + 7);
      const sum = slice.reduce((a, p) => a + p.value, 0);
      out.push({ date: slice[0].date, value: sum / slice.length });
    }
    return out;
  }, [points]);

  const maxVal = useMemo(() => {
    const vals = display.map((p) => p.value);
    const peak = Math.max(0, ...vals, target ?? 0);
    return peak > 0 ? peak * 1.1 : 1;
  }, [display, target]);

  // Round max up to a "nice" number for the Y-axis label.
  const niceMax = useMemo(() => {
    if (maxVal <= 1) return 1;
    const step = unit === "kcal" ? (maxVal > 1000 ? 500 : 100) : 1;
    return Math.ceil(maxVal / step) * step;
  }, [maxVal, unit]);

  const width = 320;
  const height = 96;
  const padTop = 6;
  const padBottom = 14;
  const padLeft = 34;
  const padRight = 4;
  const plotH = height - padTop - padBottom;
  const plotW = width - padLeft - padRight;
  const slotW = plotW / display.length;
  const barW = Math.max(2, Math.min(slotW * 0.7, 14));

  const yFor = (v: number) => padTop + plotH - (v / niceMax) * plotH;
  const targetY = target != null ? yFor(target) : null;

  function barColorClass(v: number): string {
    if (v <= 0) return "fill-muted";
    if (target == null) return "fill-primary";
    if (mode === "within") {
      const lo = target * (1 - tolerance);
      const hi = target * (1 + tolerance);
      if (v >= lo && v <= hi) return "fill-success";
      return "fill-amber-400";
    }
    if (v >= target) return "fill-success";
    return "fill-amber-400";
  }

  const labelEvery = Math.max(1, Math.ceil(display.length / 7));

  return (
    <div className="flex flex-col">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        overflow="visible"
        className="block h-24 w-full"
        role="img"
        aria-label={`Daily ${unit} chart`}
      >
        {/* Gridlines + Y-axis tick labels: 0, mid, max */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={yFor(niceMax / 2)}
          y2={yFor(niceMax / 2)}
          className="stroke-foreground"
          strokeWidth={0.5}
          opacity={0.1}
        />
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={padTop + plotH}
          y2={padTop + plotH}
          className="stroke-foreground"
          strokeWidth={0.5}
          opacity={0.15}
        />
        {/* Y-axis tick labels: 0, target, max */}
        <text
          x={padLeft - 4}
          y={padTop + plotH}
          textAnchor="end"
          dominantBaseline="middle"
          className="fill-muted-foreground tabular-nums"
          style={{ fontSize: "8px" }}
        >
          0
        </text>
        <text
          x={padLeft - 4}
          y={yFor(niceMax / 2)}
          textAnchor="end"
          dominantBaseline="middle"
          className="fill-muted-foreground tabular-nums"
          style={{ fontSize: "8px" }}
        >
          {formatValue(niceMax / 2, unit)}
        </text>
        <text
          x={padLeft - 4}
          y={padTop + 2}
          textAnchor="end"
          dominantBaseline="middle"
          className="fill-muted-foreground tabular-nums"
          style={{ fontSize: "8px" }}
        >
          {formatValue(niceMax, unit)}
        </text>
        {/* Target line + inline label */}
        {targetY != null && target != null && (
          <>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={targetY}
              y2={targetY}
              className="stroke-success"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.6}
            />
            <text
              x={padLeft - 4}
              y={targetY}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-success tabular-nums"
              style={{ fontSize: "8px" }}
            >
              {formatValue(target, unit)}
            </text>
          </>
        )}
        {/* Bars */}
        {display.map((p, i) => {
          if (p.value <= 0) return null;
          const h = (p.value / niceMax) * plotH;
          // Skip bars too small to be meaningful (< 1px) to avoid dark stubs.
          if (h < 1) return null;
          const x = padLeft + i * slotW + (slotW - barW) / 2;
          const y = padTop + plotH - h;
          return (
            <g key={p.date}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={1.5}
                className={barColorClass(p.value)}
                opacity={0.9}
              />
            </g>
          );
        })}
        {/* X-axis labels */}
        {display.map((p, i) =>
          i % labelEvery === 0 ? (
            <text
              key={`lbl-${p.date}`}
              x={padLeft + i * slotW + slotW / 2}
              y={height - 3}
              textAnchor="middle"
              className="fill-muted-foreground"
              style={{ fontSize: "8px" }}
            >
              {shortDay(p.date)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}