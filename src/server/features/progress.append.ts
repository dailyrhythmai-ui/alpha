/**
 * Shared helpers for "append-on-conflict" behaviour on free-text progress
 * answers. Used by both the TanStack server function path (manual page edits)
 * and the ElevenLabs voice agent edge function (Aria) — kept tiny and
 * dependency-free so the edge worker can inline an identical copy.
 */

const FREE_TEXT_TYPES = new Set([
  "text",
  "long_text",
  "longtext",
  "textarea",
  "paragraph",
  "reflection",
  "string",
  "shorttext",
  "short_text",
]);

export function isFreeText(responseType: string | null | undefined): boolean {
  if (!responseType) return false;
  return FREE_TEXT_TYPES.has(String(responseType).toLowerCase().replace(/[\s-]/g, "_"));
}

export function coerceToText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return String(value);
  } catch {
    return "";
  }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatTaggedChunk(
  source: "manual" | "voice" | string,
  text: string,
  now: Date = new Date(),
  tagOverride?: string,
): string {
  const tag = tagOverride ?? (source === "voice" ? "aria" : "manual");
  const hh = pad2(now.getUTCHours());
  const mm = pad2(now.getUTCMinutes());
  return `[${tag} ${hh}:${mm}] ${text.trim()}`;
}

export function mergeFreeText(existing: unknown, chunk: string): string {
  const prev = coerceToText(existing).trim();
  if (!prev) return chunk;
  return `${prev}\n\n${chunk}`;
}
