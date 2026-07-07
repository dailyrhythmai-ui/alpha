import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import {
  upsertAgentRoutineSeeds,
  purgeAgentDataForUser,
} from "@/server/features/agent/helpers.server";
import type { JsonValue } from "@/features/onboarding/types";
import { normalizePhone } from "@/lib/phone";
import { throwSupabaseError } from "@/server/features/errors";

function corrId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Validate an IANA timezone string (e.g. "Europe/London", "America/New_York").
 * Empty/null is allowed (means "no override"); any non-empty value MUST round-trip
 * through Intl. This is the single guard against Aria writing "GMT+1" or a typo
 * into user_profiles, which would silently break routine-trigger scheduling.
 */
function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const profilePatchSchema = z.object({
  first_name: z.string().trim().max(80).nullable().optional(),
  phone_number: z.string().trim().max(20).nullable().optional(),
  home_postcode: z.string().trim().max(24).nullable().optional(),
  home_location: z.string().trim().max(160).nullable().optional(),
  work_postcode: z.string().trim().max(24).nullable().optional(),
  work_location: z.string().trim().max(160).nullable().optional(),
  timezone: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .refine((v) => v === undefined || v === null || v === "" || isValidIanaTimezone(v), {
      message: "timezone must be a valid IANA zone (e.g. Europe/London)",
    }),
  locale: z.string().trim().max(24).nullable().optional(),
});

const preferencePatchSchema = z.object({
  question_key: z.string().trim().min(1).max(120),
  question_order: z.number().int().min(0).max(500),
  section: z.string().trim().min(1).max(120),
  question_text: z.string().trim().min(1).max(500),
  answer: z.unknown(),
  response_type: z.string().trim().min(1).max(80),
  output_field: z.string().trim().max(120).nullable().optional(),
  output_target: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().max(120).nullable().optional(),
  routine_key: z.string().trim().max(120).nullable().optional(),
});

const routinePatchSchema = z.object({
  routine_key: z.string().trim().min(1).max(120),
  agent_key: z.string().trim().max(120).nullable().optional(),
  enabled: z.boolean().optional(),
  scheduled_time: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable()
    .optional(),
  channel: z.string().trim().min(1).max(40).optional(),
  // Three-mode contract — see src/features/support/supportContexts.ts
  context: z.enum(["general", "tracker", "custom"]).optional(),
  custom_text: z.string().trim().max(500).nullable().optional(),
});

const saveBundleSchema = z.object({
  profile: profilePatchSchema.optional(),
  preferences: z.array(preferencePatchSchema).max(120).optional(),
  routines: z.array(routinePatchSchema).max(20).optional(),
});

const saveRoutineSchema = routinePatchSchema;

const phoneSchema = z.object({ phone_number: z.string().trim().max(20).nullable() });
const agentSchema = z.object({ agent: z.enum(["aria", "archie"]) });

type ProfilePatch = z.infer<typeof profilePatchSchema>;

function cleanNullable(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function normalizeProfilePatch(profile: ProfilePatch | undefined) {
  if (!profile) return null;
  const patch: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(profile)) {
    const cleaned = cleanNullable(value);
    if (cleaned !== undefined) patch[key] = cleaned;
  }
  return Object.keys(patch).length ? patch : null;
}

function sanitizePhone(phone: string | null | undefined) {
  const cleaned = cleanNullable(phone);
  if (!cleaned) return null;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return normalizePhone(cleaned);
}

function toJson(value: unknown): JsonValue {
  if (value === undefined) return null;
  return value as JsonValue;
}

type AgentRoutineRowLite = {
  routine_key: string;
  agent_key: string | null;
  status: string;
  scheduled_time: string | null;
  channel: string;
  context: string | null;
  custom_text: string | null;
};

function adaptSupportRoutine(row: AgentRoutineRowLite) {
  return {
    routine_key: row.routine_key,
    agent_key: row.agent_key,
    enabled: row.status === "active",
    scheduled_time: row.scheduled_time,
    channel: row.channel,
    context: row.context ?? "general",
    custom_text: row.custom_text ?? null,
  };
}

export const getProfileBundle = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: profile }, { data: preferences }, { data: routines }, { data: agents }] =
      await Promise.all([
        context.supabase
          .from("user_profiles")
          .select("*")
          .eq("user_id", context.userId)
          .maybeSingle(),
        context.supabase
          .from("user_preferences")
          .select("*")
          .eq("user_id", context.userId)
          .order("question_order"),
        context.supabase
          .from("agent_routines")
          .select("routine_key, agent_key, status, scheduled_time, channel, context, custom_text")
          .eq("user_id", context.userId),
        context.supabase.from("agents").select("key, name, agent_type").eq("status", "active"),
      ]);
    const adaptedRoutines = (routines ?? []).map((r) =>
      adaptSupportRoutine(r as unknown as AgentRoutineRowLite),
    );
    return {
      profile,
      preferences: preferences ?? [],
      routines: adaptedRoutines,
      agents: agents ?? [],
      onboarding_completed: !!profile?.onboarding_completed,
    };
  });

export const saveProfileBundle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => saveBundleSchema.parse(input))
  .handler(async ({ data, context }) => {
    const profilePatch = normalizeProfilePatch(data.profile);
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    const organisationId = await getCurrentOrganisationId();

    if (profilePatch) {
      if ("phone_number" in profilePatch)
        profilePatch.phone_number = sanitizePhone(profilePatch.phone_number);
      const { error } = await context.supabase
        .from("user_profiles")
        .upsert({ user_id: context.userId, email, ...profilePatch }, { onConflict: "user_id" });
      if (error) throwSupabaseError(error, "error");
    }

    if (data.preferences?.length) {
      const rows = data.preferences.map((preference) => ({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: preference.question_key,
        question_order: preference.question_order,
        section: preference.section,
        question_text: preference.question_text,
        answer: toJson(preference.answer),
        source: "manual",
        response_type: preference.response_type,
        output_field: preference.output_field ?? null,
        output_target: preference.output_target ?? null,
        category: preference.category ?? null,
        routine_key: preference.routine_key ?? null,
      }));
      const { error } = await context.supabase
        .from("user_preferences")
        .upsert(rows, { onConflict: "user_id,question_key" });
      if (error) throwSupabaseError(error, "error");
    }

    if (data.routines?.length) {
      await upsertAgentRoutineSeeds(
        { client: context.supabase, userId: context.userId, organisationId },
        data.routines.map((r) => ({
          routine_key: r.routine_key,
          agent_key: r.agent_key ?? null,
          enabled: r.enabled,
          scheduled_time: r.scheduled_time ?? null,
          channel: r.channel ?? null,
          context: r.context ?? null,
          custom_text: r.custom_text ?? null,
        })),
      );
    }

    return { success: true };
  });

export const saveRoutine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => saveRoutineSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    await upsertAgentRoutineSeeds(
      { client: context.supabase, userId: context.userId, organisationId },
      [
        {
          routine_key: data.routine_key,
          agent_key: data.agent_key ?? null,
          enabled: data.enabled,
          scheduled_time: data.scheduled_time ?? null,
          channel: data.channel ?? null,
          context: data.context ?? null,
          custom_text: data.custom_text ?? null,
        },
      ],
    );
    return { success: true };
  });

export const saveProfilePhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => phoneSchema.parse(input))
  .handler(async ({ data, context }) => {
    const phone = sanitizePhone(data.phone_number);
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    const { error } = await context.supabase
      .from("user_profiles")
      .upsert({ user_id: context.userId, email, phone_number: phone }, { onConflict: "user_id" });
    if (error) throwSupabaseError(error, "error");
    return { success: true, phone_number: phone };
  });

export const resetOnboardingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("user_profiles")
      .upsert(
        { user_id: context.userId, onboarding_completed: false, onboarding_completed_at: null },
        { onConflict: "user_id" },
      );
    if (error) throwSupabaseError(error, "error");
    return { success: true };
  });

export const deleteAgentData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => agentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    if (data.agent === "aria") {
      // Aria owns the Home + Progress surfaces (plus intake/onboarding).
      // Wipe onboarding answers, intake profile fields, and everything
      // the Home and Progress pages render — but keep identity
      // (first_name, email, phone_number) and timezone (needed for cron).
      await Promise.all([
        supabaseAdmin.from("user_preferences").delete().eq("user_id", userId),
        supabaseAdmin
          .from("user_profiles")
          .update({
            home_postcode: null,
            home_location: null,
            work_postcode: null,
            work_location: null,
            height_cm: null,
            weight_kg: null,
            date_of_birth: null,
            gender: null,
            locale: null,
          })
          .eq("user_id", userId),
        // Aria-tied audit_log rows: rows tagged with agent_key=main_agent in
        // payload (agent_session_started, agent_tool_called, app_tool_called).
        supabaseAdmin
          .from("audit_log")
          .delete()
          .eq("user_id", userId)
          .filter("payload->>agent_key", "eq", "main_agent"),
        // Aria flow events identified by event_type (onboarding + cross-channel
        // support spine + legacy aria_event).
        supabaseAdmin
          .from("audit_log")
          .delete()
          .eq("user_id", userId)
          .in("event_type", [
            "onboarding_voice_started",
            "onboarding_voice_aborted",
            "onboarding_completed",
            "support_reminder",
            "aria_event",
          ]),
      ]);
      const ariaFailures: string[] = [];
      const ariaSteps: Array<[string, Promise<{ error: { message: string } | null }>]> = [
        [
          "progress_logs",
          supabaseAdmin.from("progress_logs").delete().eq("user_id", userId) as unknown as Promise<{
            error: { message: string } | null;
          }>,
        ],
        [
          "agent_daily_metrics",
          supabaseAdmin
            .from("agent_daily_metrics")
            .delete()
            .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
        ],
        [
          "analytics_insights",
          supabaseAdmin
            .from("analytics_insights")
            .delete()
            .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
        ],
        [
          "analytics_results",
          supabaseAdmin
            .from("analytics_results")
            .delete()
            .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
        ],
        [
          "analytics_observations",
          supabaseAdmin
            .from("analytics_observations")
            .delete()
            .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
        ],
      ];
      for (const [table, p] of ariaSteps) {
        const { error } = await p;
        if (error) ariaFailures.push(`${table}: ${error.message}`);
      }
      if (ariaFailures.length > 0) {
        const id = corrId();
        console.error(`[srv:${id}] deleteAgentData(aria) failures:`, ariaFailures);
        throw new Error(`Something went wrong. Please try again. (ref ${id})`);
      }
      return { success: true };
    }

    // Archie owns progress, analytics and the agent spine.
    await purgeAgentDataForUser(userId);
    // Run sequentially so a partial failure surfaces with the table name
    // instead of being swallowed inside Promise.all.
    const failures: string[] = [];
    const steps: Array<[string, Promise<{ error: { message: string } | null }>]> = [
      [
        "progress_logs",
        supabaseAdmin.from("progress_logs").delete().eq("user_id", userId) as unknown as Promise<{
          error: { message: string } | null;
        }>,
      ],
      [
        "agent_daily_metrics",
        supabaseAdmin
          .from("agent_daily_metrics")
          .delete()
          .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
      ],
      [
        "analytics_insights",
        supabaseAdmin
          .from("analytics_insights")
          .delete()
          .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
      ],
      [
        "analytics_results",
        supabaseAdmin
          .from("analytics_results")
          .delete()
          .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
      ],
      [
        "analytics_observations",
        supabaseAdmin
          .from("analytics_observations")
          .delete()
          .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
      ],
      [
        "agent_tool_calls",
        supabaseAdmin
          .from("agent_tool_calls")
          .delete()
          .eq("user_id", userId) as unknown as Promise<{ error: { message: string } | null }>,
      ],
      [
        "audit_log:analytics_agent",
        supabaseAdmin
          .from("audit_log")
          .delete()
          .eq("user_id", userId)
          .filter("payload->>agent_key", "eq", "analytics_agent") as unknown as Promise<{
          error: { message: string } | null;
        }>,
      ],
      [
        "audit_log:archie_event",
        supabaseAdmin
          .from("audit_log")
          .delete()
          .eq("user_id", userId)
          .eq("event_type", "archie_event") as unknown as Promise<{
          error: { message: string } | null;
        }>,
      ],
      [
        "audit_log:habit_deleted",
        supabaseAdmin
          .from("audit_log")
          .delete()
          .eq("user_id", userId)
          .eq("event_type", "habit_deleted") as unknown as Promise<{
          error: { message: string } | null;
        }>,
      ],
    ];
    for (const [table, p] of steps) {
      const { error } = await p;
      if (error) failures.push(`${table}: ${error.message}`);
    }
    if (failures.length > 0) {
      // Never surface raw table names / Postgres error strings to the browser.
      // Log full detail server-side with a correlation id; return a generic message.
      const id = corrId();
      console.error(`[srv:${id}] deleteAgentData failures:`, failures);
      throw new Error(`Something went wrong. Please try again. (ref ${id})`);
    }
    return { success: true };
  });

export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await purgeAgentDataForUser(context.userId);
    await Promise.all([
      supabaseAdmin.from("audit_log").delete().eq("user_id", context.userId),
      supabaseAdmin.from("user_preferences").delete().eq("user_id", context.userId),
      supabaseAdmin.from("user_profiles").delete().eq("user_id", context.userId),
    ]);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) throwSupabaseError(error, "error");
    return { success: true };
  });

export const getProfileBasicsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data }, organisationId] = await Promise.all([
      context.supabase
        .from("user_profiles")
        .select("first_name")
        .eq("user_id", context.userId)
        .maybeSingle(),
      getCurrentOrganisationId().catch(() => null),
    ]);
    return {
      user_id: context.userId,
      organisation_id: organisationId,
      first_name: data?.first_name ?? null,
    };
  });

/**
 * Auto-resync the user's timezone from the device. Called on every
 * authenticated app load by `useTimezoneSync`. If the device tz differs from
 * the stored profile tz (or the profile has none), we update both
 * `user_profiles.timezone` AND every active row in `agent_routines.timezone`
 * so the cron scheduler always uses an up-to-date local zone.
 *
 * Returns `{ updated, previous, current }` so the client can show a one-time
 * toast when it actually changed.
 */
const syncTimezoneSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine(isValidIanaTimezone, { message: "invalid IANA timezone" }),
});

export const syncTimezone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => syncTimezoneSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase
      .from("user_profiles")
      .select("timezone")
      .eq("user_id", context.userId)
      .maybeSingle();

    const previous = existing?.timezone ?? null;
    if (previous === data.timezone) {
      return { updated: false, previous, current: data.timezone };
    }

    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    const { error: profileErr } = await context.supabase
      .from("user_profiles")
      .upsert(
        { user_id: context.userId, email, timezone: data.timezone },
        { onConflict: "user_id" },
      );
    if (profileErr) throwSupabaseError(profileErr, "profileErr");

    // Keep the denormalised tz on every active routine in step. Stale routine
    // tz is the #1 cause of off-by-hours scheduling bugs after travel.
    await context.supabase
      .from("agent_routines")
      .update({ timezone: data.timezone })
      .eq("user_id", context.userId)
      .eq("status", "active");

    return { updated: true, previous, current: data.timezone };
  });

const REMINDER_FREQ_QUESTION_KEY = "onb_hydration_frequency";
const reminderFrequencyPreferenceSchema = z.object({
  value: z.enum(["1_hour", "2_hours", "3_hours", "4_hours", "6_hours", "12_hours"]),
});

/**
 * Single source of truth for the home Reminder Frequency card. Writes the
 * user's selection to the same `user_preferences` row that onboarding's
 * `onb_hydration_frequency` question populates, so both surfaces stay in sync.
 */
export const updateReminderFrequencyPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => reminderFrequencyPreferenceSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();

    // Pull the canonical question metadata so we mirror what onboarding writes.
    const { data: qdef } = await context.supabase
      .from("question_definitions")
      .select("key, prompt, response_type, output_mapping, metadata")
      .eq("key", REMINDER_FREQ_QUESTION_KEY)
      .eq("status", "active")
      .maybeSingle();

    const meta = (qdef?.metadata ?? {}) as Record<string, unknown>;
    const mapping = (qdef?.output_mapping ?? {}) as Record<string, unknown>;

    const row = {
      user_id: context.userId,
      organisation_id: organisationId,
      question_key: REMINDER_FREQ_QUESTION_KEY,
      question_order: 0,
      section: typeof meta.section === "string" ? meta.section : "Wellness",
      question_text: qdef?.prompt ?? "How often should we remind you?",
      answer: data.value as unknown as JsonValue,
      source: "manual",
      response_type: qdef?.response_type ?? "single_choice",
      output_field: typeof mapping.field === "string" ? mapping.field : "hydration_frequency",
      output_target: typeof mapping.target === "string" ? mapping.target : "user_preferences",
      category: typeof mapping.category === "string" ? mapping.category : "wellness",
      routine_key: typeof mapping.routine_key === "string" ? mapping.routine_key : null,
    };

    const { error } = await context.supabase
      .from("user_preferences")
      .upsert(row, { onConflict: "user_id,question_key" });
    if (error) throwSupabaseError(error, "error");
    return { success: true, value: data.value };
  });

/**
 * Body metrics editor for the Home Body card. Writes height/weight/dob/gender
 * directly to user_profiles. Numeric fields accept null to clear.
 */
const bodyMetricsSchema = z.object({
  height_cm: z.number().positive().max(300).nullable().optional(),
  weight_kg: z.number().positive().max(500).nullable().optional(),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  gender: z.enum(["female", "male", "non_binary", "prefer_not_to_say"]).nullable().optional(),
});

export const saveBodyMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => bodyMetricsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    const patch: Record<string, unknown> = { user_id: context.userId, email };
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) patch[k] = v;
    }
    const { error } = await context.supabase
      .from("user_profiles")
      .upsert(patch as never, { onConflict: "user_id" });
    if (error) throwSupabaseError(error, "error");
    return { success: true };
  });

/**
 * Quick write-through for the Home wellness goal pills (lose/maintain/gain).
 * Mirrors what the onboarding `onb_activity_support` question writes so both
 * surfaces stay in sync.
 */
const wellnessGoalSchema = z.object({
  goal: z.enum(["lose", "maintain", "gain"]),
});

export const setWellnessGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wellnessGoalSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const { data: qdef } = await context.supabase
      .from("question_definitions")
      .select("prompt, response_type, output_mapping, metadata")
      .eq("key", "onb_activity_support")
      .eq("status", "active")
      .maybeSingle();
    const meta = (qdef?.metadata ?? {}) as Record<string, unknown>;
    const mapping = (qdef?.output_mapping ?? {}) as Record<string, unknown>;
    const row = {
      user_id: context.userId,
      organisation_id: organisationId,
      question_key: "onb_activity_support",
      question_order: 0,
      section: typeof meta.section === "string" ? meta.section : "Wellness",
      question_text: qdef?.prompt ?? "What is your activity goal?",
      answer: data.goal as unknown as JsonValue,
      source: "manual",
      response_type: qdef?.response_type ?? "single_choice",
      output_field: typeof mapping.field === "string" ? mapping.field : "activity_support",
      output_target: typeof mapping.target === "string" ? mapping.target : "user_preferences",
      category: typeof mapping.category === "string" ? mapping.category : "wellness",
      routine_key: typeof mapping.routine_key === "string" ? mapping.routine_key : null,
    };
    const { error } = await context.supabase
      .from("user_preferences")
      .upsert(row, { onConflict: "user_id,question_key" });
    if (error) throwSupabaseError(error, "error");
    return { success: true, goal: data.goal };
  });

/**
 * Wake brief type (Dawn's morning content) — single source of truth for the
 * `onb_wake_brief_type` user_preferences row. Read by wake-context loader and
 * wake-vars (outbound voice) so the brief Dawn delivers matches the user's pick.
 */
const wakeBriefTypeSchema = z.object({
  value: z.string().min(1).max(64),
});

export const setWakeBriefType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => wakeBriefTypeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const { data: qdef } = await context.supabase
      .from("question_definitions")
      .select("prompt, response_type, output_mapping, metadata")
      .eq("key", "onb_wake_brief_type")
      .eq("status", "active")
      .maybeSingle();
    const meta = (qdef?.metadata ?? {}) as Record<string, unknown>;
    const mapping = (qdef?.output_mapping ?? {}) as Record<string, unknown>;
    const row = {
      user_id: context.userId,
      organisation_id: organisationId,
      question_key: "onb_wake_brief_type",
      question_order: 0,
      section: typeof meta.section === "string" ? meta.section : "Wake Up",
      question_text: qdef?.prompt ?? "What kind of morning brief would you like?",
      answer: data.value as unknown as JsonValue,
      source: "manual",
      response_type: qdef?.response_type ?? "select",
      output_field: typeof mapping.field === "string" ? mapping.field : "wake_brief_type",
      output_target: typeof mapping.target === "string" ? mapping.target : "user_preferences",
      category: typeof mapping.category === "string" ? mapping.category : "wake",
      routine_key: typeof mapping.routine_key === "string" ? mapping.routine_key : null,
    };
    const { error } = await context.supabase
      .from("user_preferences")
      .upsert(row, { onConflict: "user_id,question_key" });
    if (error) throwSupabaseError(error, "error");
    return { success: true, value: data.value };
  });

export const getWakeBriefType = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_preferences")
      .select("answer")
      .eq("user_id", context.userId)
      .eq("question_key", "onb_wake_brief_type")
      .maybeSingle();
    const raw = data?.answer;
    const value =
      typeof raw === "string"
        ? raw
        : raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)
          ? String((raw as Record<string, unknown>).value ?? "")
          : "";
    return { value: value || "motivational" };
  });
