/**
 * Local date helpers — single source of truth for what "today" means in the
 * Daily Rhythm app. Everything that writes or reads `log_date` (Progress page,
 * progress.functions, write_progress_logs, appendSupportLog, Aria's
 * missing_progress_today loader) must go through these helpers so they can
 * never disagree on the calendar day.
 *
 * Resolution rule (server callers):
 *   1. user_profiles.timezone                ← source of truth
 *   2. tz hint passed by the caller          ← browser hint
 *   3. browser timezone (client only) / UTC  ← last resort
 *
 * SSR-safe: pure, no React, no DOM.
 */

export function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Return today's date as `YYYY-MM-DD` in the given IANA zone. */
export function todayIsoInZone(tz?: string | null): string {
  let zone = "UTC";
  if (tz && isValidIanaTimezone(tz)) {
    zone = tz;
  } else if (typeof Intl !== "undefined") {
    try {
      const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browser && isValidIanaTimezone(browser)) zone = browser;
    } catch {
      /* keep UTC */
    }
  }
  // en-CA formats as YYYY-MM-DD natively.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
}

/** Return `YYYY-MM-DD` shifted by `days` (positive or negative) using a pure calendar shift. */
export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Return the 7 ISO dates of the current calendar week (Mon → Sun) anchored
 * to "today" in the given IANA zone. Used by per-day strips on the
 * /analytics page so all pillar / agent cards share a single Mon→Sun axis.
 */
export function currentWeekIsosInZone(tz?: string | null): string[] {
  const today = todayIsoInZone(tz);
  const [y, m, d] = today.split("-").map((s) => Number.parseInt(s, 10));
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  // JS getUTCDay: 0=Sun..6=Sat. Convert to Mon=0..Sun=6.
  const monIndex = (dt.getUTCDay() + 6) % 7;
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    out.push(shiftIsoDate(today, i - monIndex));
  }
  return out;
}

/**
 * Return the Monday (`YYYY-MM-DD`) of the calendar week containing the given
 * ISO date. Weeks are Mon → Sun, matching `currentWeekIsosInZone`. Pure: no
 * timezone parameter — the caller decides what calendar day to anchor to
 * (typically via `todayIsoInZone(tz)`).
 */
export function weekStartIso(iso: string): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const monIndex = (dt.getUTCDay() + 6) % 7;
  return shiftIsoDate(iso, -monIndex);
}

/**
 * Return the Monday (`YYYY-MM-DD`) of the current calendar week in the given
 * IANA zone. Convenience wrapper around `weekStartIso(todayIsoInZone(tz))`.
 */
export function currentWeekStartIso(tz?: string | null): string {
  return weekStartIso(todayIsoInZone(tz));
}

/**
 * Return the Monday (`YYYY-MM-DD`) of the calendar week immediately before
 * the current week, in the given IANA zone.
 */
export function previousWeekStartIso(tz?: string | null): string {
  return shiftIsoDate(currentWeekStartIso(tz), -7);
}

/**
 * Edit-lock policy: only the current week and the previous week are
 * editable. Weeks older than the previous-week Monday are read-only.
 */
export function isWeekEditable(weekIso: string, tz?: string | null): boolean {
  const start = weekStartIso(weekIso);
  return start >= previousWeekStartIso(tz);
}

/** Is the given `YYYY-MM-DD` log date inside the current or previous week? */
export function isDateEditable(dateIso: string, tz?: string | null): boolean {
  return dateIso >= previousWeekStartIso(tz);
}

/** Return `YYYY-MM-DD` for the given Date as observed in the given IANA zone. */
export function localDateIsoForDate(date: Date, tz?: string | null): string {
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(date);
}

/**
 * Convert a "naive local" date+time in the given IANA zone to a UTC Date.
 * Handles DST correctly via a one-shot offset correction.
 */
export function localNaiveToUtc(ymd: string, hh: number, mm: number, tz: string): Date {
  const guess = new Date(`${ymd}T${pad2(hh)}:${pad2(mm)}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: isValidIanaTimezone(tz) ? tz : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const localAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  const offsetMs = localAsUtc - guess.getTime();
  return new Date(guess.getTime() - offsetMs);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Parse a user-stated `at` string into a UTC Date.
 * Accepts: `HH:mm` (today in zone), `YYYY-MM-DDTHH:mm` (naive local in zone),
 * or any string `new Date()` can parse (ISO with offset / Z).
 * Returns `null` if the input is unparseable.
 */
export function parseAtToDate(at: string | null | undefined, tz: string): Date | null {
  if (!at) return null;
  const s = at.trim();
  if (!s) return null;
  const hhmm = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s);
  if (hhmm) {
    const today = todayIsoInZone(tz);
    return localNaiveToUtc(today, Number(hhmm[1]), Number(hhmm[2]), tz);
  }
  const naive = /^(\d{4}-\d{2}-\d{2})T([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
  if (naive) {
    return localNaiveToUtc(naive[1], Number(naive[2]), Number(naive[3]), tz);
  }
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** Browser's current IANA timezone, or `null` if unavailable. */
export function browserTimezone(): string | null {
  if (typeof Intl === "undefined") return null;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidIanaTimezone(tz) ? tz : null;
  } catch {
    return null;
  }
}
