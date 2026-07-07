// Generic math + grouping helpers shared across analytics modules.
// deno-lint-ignore-file no-explicit-any

export function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function avg(xs: number[]) {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export function linearSlope(ys: number[]) {
  const n = ys.length;
  const xs = Array.from({ length: n }, (_, i) => i);
  const xm = avg(xs);
  const ym = avg(ys);
  let num = 0,
    den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xm) * (ys[i] - ym);
    den += (xs[i] - xm) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

export function pearson(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 2) return null;
  const xm = avg(xs);
  const ym = avg(ys);
  let num = 0,
    dx = 0,
    dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xm) * (ys[i] - ym);
    dx += (xs[i] - xm) ** 2;
    dy += (ys[i] - ym) ** 2;
  }
  const den = Math.sqrt(dx * dy);
  if (den === 0) return null;
  return num / den;
}

export function groupBy<T, K>(arr: T[], fn: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const item of arr) {
    const k = fn(item);
    const list = m.get(k) ?? [];
    list.push(item);
    m.set(k, list);
  }
  return m;
}

export function dayPartFromSection(section: string | null): string | null {
  if (!section) return null;
  const s = section.toLowerCase();
  if (s.includes("wake") || s.includes("morning")) return "morning";
  if (s.includes("work")) return "midday";
  if (s.includes("wellness")) return "afternoon";
  if (s.includes("wind") || s.includes("evening")) return "evening";
  if (s.includes("sleep") || s.includes("night")) return "night";
  return null;
}

export function mappingKey(org: string, qsk: string, qk: string, field: string | null) {
  return `${org}|${qsk}|${qk}|${field ?? ""}`;
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}
