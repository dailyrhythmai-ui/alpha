/**
 * Read + write App Notification preferences. Stored as `app_notifications_*`
 * keys in `user_preferences` (single source of truth for app/agent settings).
 *
 * Per-agent toggles come from the shared notification-agents registry
 * (`src/lib/notification-agents.ts`), so adding a new pillar agent does not
 * require touching this file. Intensity stays the one fixed key.
 *
 *   app_notifications_enabled_<short_key> : boolean    (per registered agent, default true)
 *   app_notifications_intensity            : "low" | "moderate" | "high"  (default "moderate")
 *
 * The underlying engine is the `notification-planner` edge function.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { NOTIFICATION_AGENTS } from "@/lib/notification-agents";

const AGENT_PREF_KEYS = NOTIFICATION_AGENTS.map((a) => a.pref_key);
const INTENSITY_KEY = "app_notifications_intensity" as const;
const KEYS: string[] = [...AGENT_PREF_KEYS, INTENSITY_KEY];

export type AppNotificationPrefs = {
  [pref_key: string]: boolean | "low" | "moderate" | "high";
} & {
  app_notifications_intensity: "low" | "moderate" | "high";
};

const DEFAULTS: AppNotificationPrefs = (() => {
  const out: Record<string, unknown> = {
    [INTENSITY_KEY]: "moderate",
  };
  for (const a of NOTIFICATION_AGENTS) out[a.pref_key] = a.default_enabled;
  return out as AppNotificationPrefs;
})();

export const getAppNotificationPrefs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("user_preferences")
      .select("question_key, answer")
      .eq("user_id", userId)
      .in("question_key", KEYS);
    const prefs: Record<string, unknown> = { ...DEFAULTS };
    const allow = new Set(KEYS);
    for (const row of (data ?? []) as Array<{ question_key: string; answer: unknown }>) {
      if (!allow.has(row.question_key)) continue;
      prefs[row.question_key] = row.answer;
    }
    return prefs as AppNotificationPrefs;
  });

const Input = z
  .object(
    Object.fromEntries([
      ...AGENT_PREF_KEYS.map((k) => [k, z.boolean().optional()] as const),
      [INTENSITY_KEY, z.enum(["low", "moderate", "high"]).optional()] as const,
    ]),
  )
  .strict();

export const setAppNotificationPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const organisationId = await getCurrentOrganisationId();

    const rows = Object.entries(data).map(([key, value], i) => ({
      user_id: userId,
      organisation_id: organisationId,
      question_key: key,
      question_order: 9000 + i,
      section: "notifications",
      question_text: key,
      answer: value as never,
      source: "settings",
      response_type: typeof value === "boolean" ? "boolean" : "single_choice",
    }));

    if (rows.length === 0) return { ok: true };
    const { error } = await supabase
      .from("user_preferences")
      .upsert(rows, { onConflict: "user_id,question_key" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });