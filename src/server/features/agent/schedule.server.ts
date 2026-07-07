/**
 * computeNextRunAt — derive a UTC ISO timestamp for the next time a routine
 * with `scheduled_time` (HH:MM[:SS]) should fire in the given IANA timezone.
 *
 * Used by the agent upsert path so `agent_routines.next_run_at` is always
 * populated when a user saves their daily check-in. The dispatcher
 * (`routine-trigger`) still computes "is due now" from scheduled_time + tz
 * directly each minute — `next_run_at` is the source of truth for the UI and
 * for debugging ("is this routine actually scheduled?").
 *
 * Returns null when scheduled_time is missing or when the timezone is invalid
 * (we never silently default to a region — see edge-vs-tanstack-split memory).
 */
function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function parseHHMM(value: string): { h: number; m: number; s: number } | null {
  const match = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const s = match[3] ? parseInt(match[3], 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(m) || Number.isNaN(s)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59 || s < 0 || s > 59) return null;
  return { h, m, s };
}

/**
 * Compute the UTC instant corresponding to `YYYY-MM-DD HH:MM:SS` interpreted
 * in `tz`. Works by binary-searching the offset via Intl formatting.
 */
function utcMsForLocal(
  year: number,
  month: number,
  day: number,
  h: number,
  m: number,
  s: number,
  tz: string,
): number {
  // Start with naive UTC, then correct using the zone's offset for that instant.
  const naive = Date.UTC(year, month - 1, day, h, m, s);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  // First pass
  let guess = naive;
  for (let i = 0; i < 2; i++) {
    const parts = fmt.formatToParts(new Date(guess));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const localised = Date.UTC(
      parseInt(get("year"), 10),
      parseInt(get("month"), 10) - 1,
      parseInt(get("day"), 10),
      parseInt(get("hour"), 10),
      parseInt(get("minute"), 10),
      parseInt(get("second"), 10),
    );
    const offset = localised - guess;
    guess = naive - offset;
  }
  return guess;
}

export function computeNextRunAt(
  scheduledTime: string | null | undefined,
  timezone: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!scheduledTime) return null;
  const tz = timezone && isValidIanaTimezone(timezone) ? timezone : null;
  if (!tz) return null;
  const parts = parseHHMM(scheduledTime);
  if (!parts) return null;

  // Today's calendar date in the target zone.
  const dayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dayParts = dayFmt.formatToParts(now);
  const get = (t: string) => dayParts.find((p) => p.type === t)?.value ?? "00";
  const y = parseInt(get("year"), 10);
  const mo = parseInt(get("month"), 10);
  const d = parseInt(get("day"), 10);

  let candidateMs = utcMsForLocal(y, mo, d, parts.h, parts.m, parts.s, tz);
  if (candidateMs <= now.getTime()) {
    // Roll to tomorrow (in the target zone).
    const tomorrowUtc = new Date(Date.UTC(y, mo - 1, d) + 24 * 60 * 60 * 1000);
    const ty = tomorrowUtc.getUTCFullYear();
    const tm = tomorrowUtc.getUTCMonth() + 1;
    const td = tomorrowUtc.getUTCDate();
    candidateMs = utcMsForLocal(ty, tm, td, parts.h, parts.m, parts.s, tz);
  }
  return new Date(candidateMs).toISOString();
}
