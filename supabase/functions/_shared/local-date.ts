/**
 * Deno mirror of src/lib/local-date.ts. Keep the two in sync.
 *
 * Used by edge handlers (agent-tool-handler, support handlers) so that the
 * `log_date` they write matches the user's local calendar day, the same as
 * the Progress page and Aria's missing_progress_today loader.
 */

export function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Today's date as `YYYY-MM-DD` in the given IANA zone (or UTC if unknown). */
export function todayIsoInZone(tz?: string | null): string {
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
}

/** `YYYY-MM-DD` shifted by `days`, calendar-pure. */
export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Return `YYYY-MM-DD` for the given Date as observed in the given IANA zone. */
export function localDateIsoForDate(date: Date, tz?: string | null): string {
  const zone = tz && isValidIanaTimezone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(date);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Convert a "naive local" date+time in the given IANA zone to a UTC Date. */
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
  return new Date(guess.getTime() - (localAsUtc - guess.getTime()));
}

/**
 * Parse a user-stated `at` string into a UTC Date.
 * Accepts: `HH:mm` (today in zone), `YYYY-MM-DDTHH:mm` (naive local in zone),
 * or any string `new Date()` can parse. Returns `null` if unparseable.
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

/**
 * Resolve which timezone to use for a given user. Caller passes the admin
 * client (service role) so this works from voice/agent handlers regardless
 * of RLS context.
 *
 * Order: user_profiles.timezone → tz hint → "UTC".
 */
export async function resolveUserTimezone(
  // deno-lint-ignore no-explicit-any
  admin: any,
  userId: string,
  hint?: string | null,
): Promise<string> {
  try {
    const { data } = await admin
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle();
    const profileTz = data?.timezone;
    if (profileTz && isValidIanaTimezone(profileTz)) return profileTz;
  } catch {
    /* fall through */
  }
  if (hint && isValidIanaTimezone(hint)) return hint;
  return "UTC";
}
