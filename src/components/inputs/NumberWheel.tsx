import { useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { ACCENT, glassInput } from "@/design-system";

const ITEM_H = 40;

interface NumberWheelProps {
  value: number | null;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  label?: string;
  className?: string;
}

/**
 * iOS-style scroll wheel for picking an integer in [min, max].
 * Sibling of TimeWheel — same glass surface, snap rows, top/bottom fades.
 */
export function NumberWheel({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix = "",
  label,
  className,
}: NumberWheelProps) {
  const items = useMemo(() => {
    const arr: number[] = [];
    for (let i = min; i <= max; i += step) arr.push(i);
    return arr;
  }, [min, max, step]);

  const fallback = items[Math.floor(items.length / 2)] ?? min;
  const selected = value ?? fallback;
  const initialised = useRef(false);

  return (
    <div className={cn("flex w-full flex-col items-center gap-2", className)}>
      {label && <span className="text-xs font-medium text-muted-foreground">{label}</span>}
      <div className={cn("relative h-[180px] w-full overflow-hidden", glassInput)}>
        <div
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 h-10 -translate-y-1/2 border-y border-[hsl(${ACCENT})]/30 bg-[hsl(${ACCENT})]/5`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-background/90 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-background/90 to-transparent" />
        <div
          className="h-full snap-y snap-mandatory overflow-y-auto"
          style={{
            scrollbarWidth: "none",
            touchAction: "pan-y",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
          }}
          ref={(el) => {
            if (el && !initialised.current) {
              const idx = items.indexOf(selected);
              const target = idx >= 0 ? idx : Math.floor(items.length / 2);
              el.scrollTop = target * ITEM_H;
              initialised.current = true;
            }
          }}
          onScroll={(e) => {
            const idx = Math.round(e.currentTarget.scrollTop / ITEM_H);
            const clamped = Math.max(0, Math.min(idx, items.length - 1));
            const next = items[clamped];
            if (next != null && next !== value) onChange(next);
          }}
        >
          <div style={{ height: 70 }} />
          {items.map((n) => (
            <button
              type="button"
              key={n}
              className={cn(
                "flex h-10 w-full snap-center items-center justify-center text-sm transition-colors touch-manipulation",
                n === selected
                  ? `scale-105 font-semibold text-[hsl(${ACCENT})]`
                  : "text-muted-foreground/40",
              )}
              onClick={() => onChange(n)}
            >
              {n}
              {suffix}
            </button>
          ))}
          <div style={{ height: 70 }} />
        </div>
      </div>
    </div>
  );
}
