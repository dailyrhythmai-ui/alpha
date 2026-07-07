// SSR-stable formatters. Avoid Intl/locale APIs that differ between server and client.

export function fmtNumber(n: number): string {
  // Group thousands with a thin space (locale-independent).
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(n)).toString();
  const grouped = abs.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + grouped;
}

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

/** SSR-stable duration in ms or seconds. */
export function fmtDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  return `${s.toFixed(s >= 10 ? 0 : 1)}s`;
}

/** SSR-stable fixed-digit average (avoids implicit locale conversion). */
export function fmtAverage(n: number, digits = 1): string {
  return n.toFixed(digits);
}
