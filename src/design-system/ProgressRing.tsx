import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type ProgressRingTone = "primary" | "success" | "warning" | "danger" | "muted";
export type ProgressRingVariant = "default" | "onDark";

interface ProgressRingProps {
  /** Either 0–1 or 0–100. Auto-detected. */
  value: number;
  size?: number;
  strokeWidth?: number;
  /** Override label. Defaults to `${rounded}%`. */
  label?: string;
  showLabel?: boolean;
  tone?: ProgressRingTone;
  variant?: ProgressRingVariant;
  className?: string;
  srLabel?: string;
  /** Optional CSS color override for the progress arc (wins over tone/variant). */
  arcColor?: string;
}

const TONE_STROKE: Record<ProgressRingTone, string> = {
  primary: "stroke-primary",
  success: "stroke-success",
  warning: "stroke-amber-500",
  danger: "stroke-destructive",
  muted: "stroke-muted-foreground",
};

/**
 * Shared circular progress ring with a centred label.
 *
 * Sizing rule: the inner usable diameter is `size - strokeWidth*2`.
 * The label font-size is computed from that inner diameter (~32%) so the
 * stroke never visually crowds the digits — even at 99% / 100%.
 * Pick `size` so the largest expected label fits comfortably; defaults
 * (size=64, strokeWidth=4) are tuned for a "NN%" label.
 */
export function ProgressRing({
  value,
  size = 64,
  strokeWidth = 4,
  label,
  showLabel = true,
  tone = "primary",
  variant = "default",
  className,
  srLabel,
  arcColor,
}: ProgressRingProps) {
  const pct = Math.max(0, Math.min(100, value <= 1 ? value * 100 : value));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  const innerDiameter = size - strokeWidth * 2;
  const fontSize = Math.max(8, Math.floor(innerDiameter * 0.32));

  const trackClass = variant === "onDark" ? "stroke-white/15" : "stroke-muted/30";
  const arcClass = arcColor
    ? undefined
    : variant === "onDark"
      ? "stroke-white/85"
      : TONE_STROKE[tone];
  const labelClass = variant === "onDark" ? "text-white" : "text-foreground";

  const display = label ?? `${Math.round(pct)}%`;

  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role={srLabel ? "img" : undefined}
      aria-label={srLabel}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          className={trackClass}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className={arcClass}
          style={arcColor ? { stroke: arcColor } : undefined}
        />
      </svg>
      {showLabel ? (
        <span
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center font-bold tabular-nums leading-none",
            labelClass,
          )}
          style={{ fontSize }}
        >
          {display}
        </span>
      ) : null}
    </div>
  );
}
