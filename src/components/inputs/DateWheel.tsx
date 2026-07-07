import { useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { ACCENT, glassInput } from "@/design-system";

const ITEM_H = 40;

const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

interface DateWheelProps {
  /** ISO `YYYY-MM-DD` string, or empty for none. */
  value: string | null;
  onChange: (value: string) => void;
  minYear?: number;
  maxYear?: number;
  className?: string;
}

function daysInMonth(year: number, month1: number): number {
  // month1 = 1..12
  return new Date(year, month1, 0).getDate();
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function parseValue(value: string | null, fallbackYear: number): { y: number; m: number; d: number } {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [ys, ms, ds] = value.split("-");
    return { y: Number(ys), m: Number(ms), d: Number(ds) };
  }
  return { y: fallbackYear, m: 1, d: 1 };
}

interface ColumnProps<T> {
  items: T[];
  selected: T;
  render: (item: T) => string;
  onSelect: (item: T) => void;
}

function WheelColumn<T extends string | number>({ items, selected, render, onSelect }: ColumnProps<T>) {
  const initialised = useRef(false);
  const lastSelected = useRef<T>(selected);

  return (
    <div
      className="h-full flex-1 snap-y snap-mandatory overflow-y-auto"
      style={{
        scrollbarWidth: "none",
        touchAction: "pan-y",
        overscrollBehavior: "contain",
        WebkitOverflowScrolling: "touch",
      }}
      ref={(el) => {
        if (!el) return;
        if (!initialised.current) {
          const idx = items.indexOf(selected);
          el.scrollTop = (idx >= 0 ? idx : 0) * ITEM_H;
          initialised.current = true;
          lastSelected.current = selected;
          return;
        }
        // Re-sync when selection changes externally (e.g. day clamps).
        if (lastSelected.current !== selected) {
          const idx = items.indexOf(selected);
          if (idx >= 0) el.scrollTop = idx * ITEM_H;
          lastSelected.current = selected;
        }
      }}
      onScroll={(e) => {
        const idx = Math.round(e.currentTarget.scrollTop / ITEM_H);
        const clamped = Math.max(0, Math.min(idx, items.length - 1));
        const next = items[clamped];
        if (next != null && next !== selected) {
          lastSelected.current = next;
          onSelect(next);
        }
      }}
    >
      <div style={{ height: 70 }} />
      {items.map((item) => (
        <button
          type="button"
          key={String(item)}
          className={cn(
            "flex h-10 w-full snap-center items-center justify-center text-sm transition-colors touch-manipulation",
            item === selected
              ? `scale-105 font-semibold text-[hsl(${ACCENT})]`
              : "text-muted-foreground/40",
          )}
          onClick={() => onSelect(item)}
        >
          {render(item)}
        </button>
      ))}
      <div style={{ height: 70 }} />
    </div>
  );
}

/**
 * iOS-style 3-column date picker (day / month / year). Glass surface,
 * snap rows, top/bottom fades — sibling of NumberWheel and TimeWheel.
 */
export function DateWheel({
  value,
  onChange,
  minYear,
  maxYear,
  className,
}: DateWheelProps) {
  const currentYear = new Date().getFullYear();
  const yMin = minYear ?? currentYear - 100;
  const yMax = maxYear ?? currentYear;

  const fallbackYear = Math.min(yMax, Math.max(yMin, currentYear - 30));
  const parsed = parseValue(value, fallbackYear);
  const y = Math.min(yMax, Math.max(yMin, parsed.y));
  const m = Math.min(12, Math.max(1, parsed.m));
  const maxDay = daysInMonth(y, m);
  const d = Math.min(maxDay, Math.max(1, parsed.d));

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let i = yMax; i >= yMin; i -= 1) arr.push(i);
    return arr;
  }, [yMin, yMax]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);
  const days = useMemo(
    () => Array.from({ length: maxDay }, (_, i) => i + 1),
    [maxDay],
  );

  const emit = (nextY: number, nextM: number, nextD: number) => {
    const clampedDay = Math.min(nextD, daysInMonth(nextY, nextM));
    onChange(`${nextY}-${pad(nextM)}-${pad(clampedDay)}`);
  };

  return (
    <div className={cn("relative w-full", className)}>
      <div className={cn("relative h-[180px] overflow-hidden", glassInput)}>
        <div
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 h-10 -translate-y-1/2 border-y border-[hsl(${ACCENT})]/30 bg-[hsl(${ACCENT})]/5`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-background/90 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-background/90 to-transparent" />
        <div className="flex h-full">
          <WheelColumn
            items={days}
            selected={d}
            render={(n) => String(n)}
            onSelect={(n) => emit(y, m, n)}
          />
          <WheelColumn
            items={months}
            selected={m}
            render={(n) => MONTH_LABELS[n - 1]}
            onSelect={(n) => emit(y, n, d)}
          />
          <WheelColumn
            items={years}
            selected={y}
            render={(n) => String(n)}
            onSelect={(n) => emit(n, m, d)}
          />
        </div>
      </div>
    </div>
  );
}