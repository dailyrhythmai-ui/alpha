/**
 * Parse the merged `prg_reflection_summary.answer` string into ordered
 * chunks, each tagged with its source (which agent or `me` for UI mood-note)
 * and the HH:MM the chunk was written.
 *
 * Canonical chunk format produced by:
 *   - `formatTaggedChunk()` in `src/server/features/progress.append.ts`
 *     (UI + manual progress writes)
 *   - the Deno mirror in `supabase/functions/_shared/actions.ts`
 *     (voice-agent `append_reflection` action)
 *
 * Both writers emit `[<tag> HH:MM] <text>` and join multiple chunks with a
 * blank line. We tolerate legacy untagged `[HH:MM] text` entries (returned
 * with `tag = "unknown"`) and any leftover free-form text.
 */

export interface ReflectionChunk {
  tag: string;
  time: string | null;
  text: string;
}

const TAGGED = /^\[([\w-]+)\s+(\d{2}:\d{2})\]\s*([\s\S]*)$/;
const TIME_ONLY = /^\[(\d{2}:\d{2})\]\s*([\s\S]*)$/;

export function parseReflectionChunks(text: string | null | undefined): ReflectionChunk[] {
  if (!text) return [];
  const trimmed = String(text).trim();
  if (!trimmed) return [];

  return trimmed
    .split(/\n{2,}/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0)
    .map((seg) => {
      const tagged = TAGGED.exec(seg);
      if (tagged) {
        return { tag: tagged[1].toLowerCase(), time: tagged[2], text: tagged[3].trim() };
      }
      const timeOnly = TIME_ONLY.exec(seg);
      if (timeOnly) {
        return { tag: "unknown", time: timeOnly[1], text: timeOnly[2].trim() };
      }
      return { tag: "unknown", time: null, text: seg };
    });
}