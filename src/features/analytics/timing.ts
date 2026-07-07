import { todayIsoInZone, shiftIsoDate, currentWeekIsosInZone } from "@/lib/local-date";

export type TimingStatus = "on_time" | "early" | "late" | "no_data";

export type TimingDay = {
  iso: string;
  day: string;
  status: TimingStatus;
  deltaMin: number | null;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function dayLabelFor(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return DAY_LABELS[dt.getUTCDay()] ?? "";
}

/** Parse "HH:MM" or "HH:MM:SS" → minutes since midnight. */
export function parseHHMM(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

/** Positive = late vs target, negative = early. Wraps within ±12h. */
export function deltaMinutes(actual: string | null, target: string | null): number | null {
  const a = parseHHMM(actual);
  const t = parseHHMM(target);
  if (a === null || t === null) return null;
  let diff = a - t;
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return diff;
}

export function formatTime12(time: string | null | undefined, fallback = ","): string {
  const mins = parseHHMM(time ?? null);
  if (mins === null) return fallback;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

export type DriftSummary = {
  text: string;
  tone: "muted" | "success" | "primary" | "destructive";
};

export function driftSummary(avg: number | null): DriftSummary {
  if (avg === null) return { text: "Not enough data", tone: "muted" };
  if (Math.abs(avg) > 120) return { text: "Still calibrating", tone: "muted" };
  if (Math.abs(avg) <= 5) return { text: "Right on time", tone: "success" };
  if (avg < 0) return { text: `${Math.abs(avg)} min early on average`, tone: "success" };
  if (avg <= 15) return { text: `${avg} min late on average`, tone: "primary" };
  return { text: `${avg} min late on average`, tone: "destructive" };
}

export function buildCurrentWeek<T extends { log_date: string }>(
  daily: T[],
  pickActual: (row: T) => string | null,
  target: string | null,
  onTimeWindowMin = 15,
  earlyThresholdMin?: number,
): TimingDay[] {
  const earlyCut = earlyThresholdMin ?? onTimeWindowMin + 1;
  const byDate = new Map<string, T>();
  for (const r of daily) byDate.set(r.log_date, r);
  const out: TimingDay[] = [];
  for (const iso of currentWeekIsosInZone()) {
    const row = byDate.get(iso);
    const actual = row ? pickActual(row) : null;
    const delta = deltaMinutes(actual, target);
    if (delta === null) {
      out.push({ iso, day: dayLabelFor(iso), status: "no_data", deltaMin: null });
    } else if (Math.abs(delta) <= onTimeWindowMin) {
      out.push({ iso, day: dayLabelFor(iso), status: "on_time", deltaMin: delta });
    } else if (delta <= -earlyCut) {
      out.push({ iso, day: dayLabelFor(iso), status: "early", deltaMin: delta });
    } else if (delta > onTimeWindowMin) {
      out.push({ iso, day: dayLabelFor(iso), status: "late", deltaMin: delta });
    } else {
      // Slightly early but inside the early-threshold band → treat as on-time
      out.push({ iso, day: dayLabelFor(iso), status: "on_time", deltaMin: delta });
    }
  }
  return out;
}

/** Backwards-compat alias — prefer `buildCurrentWeek`. */
export const buildLast7 = buildCurrentWeek;

/** 7-day window ending today; returns ISO dates. Kept for callers outside the week-strip UI. */
export function last7Isos(): string[] {
  const today = todayIsoInZone();
  const out: string[] = [];
  for (let i = 6; i >= 0; i--) out.push(shiftIsoDate(today, -i));
  return out;
}

export const TONE_BG: Record<DriftSummary["tone"], string> = {
  muted: "bg-muted-foreground",
  success: "bg-success",
  primary: "bg-primary",
  destructive: "bg-destructive",
};

export const TONE_TEXT: Record<DriftSummary["tone"], string> = {
  muted: "text-muted-foreground",
  success: "text-success",
  primary: "text-primary",
  destructive: "text-destructive",
};
