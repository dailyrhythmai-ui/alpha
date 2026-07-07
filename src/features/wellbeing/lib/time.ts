/**
 * Shared time helpers for wellbeing log popovers/sheets (hydration,
 * nutrition, activity). Single source so the TimeWheel default, ISO
 * parsing, and date+time combination behave identically everywhere.
 */

/** Current local time snapped to the nearest 15-minute step, HH:MM. */
export function nowHHMM(): string {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(Math.floor(d.getMinutes() / 15) * 15).padStart(2, "0");
  return `${h}:${m}`;
}

/** Format an ISO timestamp as local HH:MM (snapped to 15-min step). */
export function formatHHMM(iso: string | null | undefined): string {
  if (!iso) return nowHHMM();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return nowHHMM();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(Math.floor(d.getMinutes() / 15) * 15).padStart(2, "0");
  return `${h}:${m}`;
}

/**
 * Combine a YYYY-MM-DD calendar day (the Progress page's `logDate`) with
 * an HH:MM time-of-day into an ISO timestamp in the user's LOCAL zone.
 * The server re-resolves `log_date` from `at` + the profile timezone.
 */
export function combineDateAndTime(logDate: string, hhmm: string): string {
  const [h, m] = hhmm.split(":").map((s) => Number(s));
  const [y, mo, d] = logDate.split("-").map((s) => Number(s));
  const local = new Date(y, (mo ?? 1) - 1, d ?? 1, h || 0, m || 0, 0, 0);
  return local.toISOString();
}

/** IANA timezone hint for the server (best-effort). */
export function browserTz(): string | undefined {
  return typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : undefined;
}