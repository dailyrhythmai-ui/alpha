/**
 * Reflection context loader — shared read-side awareness for any agent that
 * may append to `prg_reflection_summary`. Tells the agent what's already in
 * today's reflection journal (with the most-recent author tag), so it can
 * decide whether to add to it or skip.
 *
 * Variables produced:
 *   - reflection_text_today        last ~500 chars of today's reflection
 *   - reflection_logged_today      "true" | "false"
 *   - reflection_last_source       most recent "[tag …]" prefix, e.g. "aria",
 *                                  "dawn", "medi", "ellen", "manual", or "".
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { todayIsoInZone, isValidIanaTimezone } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

const MAX_CHARS = 500;

function coerceText(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)) {
    const v = (raw as Record<string, unknown>).value;
    if (typeof v === "string") return v;
  }
  return "";
}

function extractLastTag(text: string): string {
  // Find the LAST "[tag HH:MM]" prefix in the text, return tag.
  const matches = [...text.matchAll(/\[([a-z0-9_]+)\s+\d{2}:\d{2}\]/gi)];
  if (!matches.length) return "";
  return matches[matches.length - 1][1].toLowerCase();
}

export const getReflectionContextFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle();
    const profileTz = (profile?.timezone as string | null | undefined) ?? null;
    const zone = profileTz && isValidIanaTimezone(profileTz) ? profileTz : null;
    const today = todayIsoInZone(zone);

    const { data: row } = await supabase
      .from("progress_logs")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", "prg_reflection_summary")
      .eq("log_date", today)
      .maybeSingle();

    const full = coerceText(row?.answer);
    const trimmed = full.length > MAX_CHARS ? `…${full.slice(-MAX_CHARS)}` : full;
    return {
      reflection_text_today: trimmed,
      reflection_logged_today: full.trim() ? "true" : "false",
      reflection_last_source: extractLastTag(full),
    };
  });

export const EMPTY_REFLECTION: Record<string, string> = {
  reflection_text_today: "",
  reflection_logged_today: "false",
  reflection_last_source: "",
};

const cache = new Map<string, { value: Record<string, string>; at: number }>();
const inflight = new Map<string, Promise<Record<string, string>>>();
const TTL_MS = 30_000;

export async function loadReflectionContextFor(agentKey: string): Promise<Record<string, string>> {
  const hit = cache.get(agentKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const pending = inflight.get(agentKey);
  if (pending) return pending;
  const promise = (async () => {
    try {
      const ctx = await callAuthedServerFn(getReflectionContextFn);
      const value = ctx ?? EMPTY_REFLECTION;
      cache.set(agentKey, { value, at: Date.now() });
      return value;
    } catch (err) {
      console.error("[reflection-context] fetch failed:", err);
      return EMPTY_REFLECTION;
    }
  })().finally(() => inflight.delete(agentKey));
  inflight.set(agentKey, promise);
  return promise;
}
