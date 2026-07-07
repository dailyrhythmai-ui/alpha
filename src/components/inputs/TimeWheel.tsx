import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { ACCENT, glassInput } from "@/design-system";

const ALL_TIMES = Array.from(
  { length: 96 },
  (_, i) =>
    `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
);

interface TimeWheelProps {
  /** "HH:MM" — empty string defaults to 07:00 visually. */
  value: string;
  /** Fired on every snap change while scrolling. */
  onChange: (value: string) => void;
  /** Fired when the user taps a row to confirm. */
  onCommit?: (value: string) => void;
  className?: string;
  /** Overall wheel height in px. Default 200. Use 140 in compact popups. */
  height?: number;
  /** When true, show a Clear link and don't auto-commit a default on mount. */
  allowClear?: boolean;
}

const ITEM_H = 40;

/**
 * iOS-style scroll wheel for picking a time in 15-minute increments.
 * Used in onboarding, settings sheets, notifications — everywhere
 * the app needs a time input.
 */
export function TimeWheel({ value, onChange, onCommit, className, height = 200, allowClear = false }: TimeWheelProps) {
  const selectedTime = value || "07:00";
  const initialised = useRef(false);
  const pad = Math.round((height - ITEM_H) / 2);
  const fade = Math.round(height * 0.4);

  // Ensure a value is committed on mount even if the user never drags.
  useEffect(() => {
    if (!value && !allowClear) onChange(selectedTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn("relative w-full", className)}>
      <div
        className={cn("relative overflow-hidden", glassInput)}
        style={{ height }}
      >
        <div
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 h-10 -translate-y-1/2 border-y border-[hsl(${ACCENT})]/30 bg-[hsl(${ACCENT})]/5`}
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-background/90 to-transparent"
          style={{ height: fade }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-background/90 to-transparent"
          style={{ height: fade }}
        />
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
              const idx = ALL_TIMES.indexOf(selectedTime);
              if (idx >= 0) el.scrollTop = idx * ITEM_H;
              initialised.current = true;
            }
          }}
          onScroll={(e) => {
            const idx = Math.round(e.currentTarget.scrollTop / ITEM_H);
            const clamped = Math.max(0, Math.min(idx, ALL_TIMES.length - 1));
            const next = ALL_TIMES[clamped];
            if (next && next !== value) onChange(next);
          }}
        >
          <div style={{ height: pad }} />
          {ALL_TIMES.map((t) => (
            <button
              type="button"
              key={t}
              className={cn(
                "flex h-10 w-full snap-center items-center justify-center text-sm transition-colors touch-manipulation",
                t === (value || selectedTime)
                  ? `scale-105 font-semibold text-[hsl(${ACCENT})]`
                  : "text-muted-foreground/40",
              )}
              onClick={() => {
                onChange(t);
                onCommit?.(t);
              }}
            >
              {t}
            </button>
          ))}
          <div style={{ height: pad }} />
        </div>
      </div>
      {allowClear && value ? (
        <div className="mt-1.5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              onChange("");
              onCommit?.("");
            }}
            className="text-[11px] font-medium text-muted-foreground/70 transition hover:text-foreground"
          >
            Clear
          </button>
        </div>
      ) : null}
    </div>
  );
}
