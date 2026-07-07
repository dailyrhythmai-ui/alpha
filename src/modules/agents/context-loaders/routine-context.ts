/**
 * Routine context loader — emits ElevenLabs dynamic variables for the user's
 * active routine.
 *
 *   - routine_key
 *   - context     ("general" | "custom")
 *   - custom_text
 *   - context_key
 *   - channel
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export const getRoutineContextFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ agent_key: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("agent_routines")
      .select("routine_key, context, custom_text, context_key, channel, status")
      .eq("user_id", context.userId)
      .eq("agent_key", data.agent_key)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return {
      routine_key: row?.routine_key ?? "",
      context: row?.context ?? "",
      custom_text: row?.custom_text ?? "",
      context_key: row?.context_key ?? "",
      channel: row?.channel ?? "",
    };
  });

export async function loadRoutineContextFor(agentKey: string): Promise<Record<string, string>> {
  const cached = routineCache.get(agentKey);
  const now = Date.now();
  if (cached && now - cached.at < ROUTINE_TTL_MS) return cached.value;
  const inflight = routineInflight.get(agentKey);
  if (inflight) return inflight;
  const promise = (async () => {
    try {
      const ctx = await callAuthedServerFn(getRoutineContextFn, {
        data: { agent_key: agentKey },
      });
      if (!ctx) {
        return {
          routine_key: "",
          context: "",
          custom_text: "",
          context_key: "",
          channel: "",
        };
      }
      const value = {
        routine_key: ctx.routine_key,
        context: ctx.context,
        custom_text: ctx.custom_text,
        context_key: ctx.context_key,
        channel: ctx.channel,
      };
      routineCache.set(agentKey, { value, at: Date.now() });
      return value;
    } catch (err) {
      console.error("[routine-context] fetch failed for", agentKey, err);
      return {
        routine_key: "",
        context: "",
        custom_text: "",
        context_key: "",
        channel: "",
      };
    }
  })().finally(() => {
    routineInflight.delete(agentKey);
  });
  routineInflight.set(agentKey, promise);
  return promise;
}

// Module-level dedupe + short TTL cache, keyed by agent_key.
const routineCache = new Map<string, { value: Record<string, string>; at: number }>();
const routineInflight = new Map<string, Promise<Record<string, string>>>();
const ROUTINE_TTL_MS = 60_000;
