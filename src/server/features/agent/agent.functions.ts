import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizePhone } from "@/lib/phone";
import { computeNextRunAt } from "./schedule.server";

import type { AgentRoutineRow, AgentSessionRow } from "./types";
import { throwSupabaseError } from "@/server/features/errors";

const SESSION_SELECT =
  "id, organisation_id, user_id, routine_id, routine_run_id, agent_key, routine_key, context, channel, started_at, ended_at, status, provider, provider_session_id, session_key, metadata, created_at, updated_at";

const channelSchema = z.enum(["in_app", "sms", "whatsapp", "voice"]);
// Three-mode support contract. Mirrors SUPPORT_CONTEXTS in
// src/features/support/supportContexts.ts. Add modes there first.
const supportContextSchema = z.enum(["general", "custom", "reflection", "habit"]);

const ROUTINE_SELECT =
  "id, organisation_id, user_id, agent_key, routine_key, context, custom_text, context_key, channel, phone_number, scheduled_time, timezone, status, next_run_at, metadata, created_at, updated_at";

// -------------------- list / read --------------------

export const listAgentRoutinesFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("agent_routines")
      .select(ROUTINE_SELECT)
      .in("status", ["active", "paused"])
      .order("created_at", { ascending: true });
    if (error) throwSupabaseError(error, "error");
    return { routines: (data ?? []) as unknown as AgentRoutineRow[] };
  });

// -------------------- upsert --------------------

export const upsertAgentRoutineFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        agent_key: z.string().min(1).max(64).default("support_agent"),
        routine_key: z.string().min(1).max(64),
        context: supportContextSchema,
        custom_text: z.string().min(1).max(500),
        context_key: z.string().min(1).max(128).nullable().optional(),
        channel: channelSchema,
        scheduled_time: z
          .string()
          .regex(/^\d{2}:\d{2}(:\d{2})?$/)
          .nullable()
          .optional(),
        timezone: z.string().max(64).nullable().optional(),
        status: z.enum(["active", "paused"]).optional(),
        // Optional atomic phone save. When present and channel != in_app we
        // normalise + persist to user_profiles in the same call so the card
        // never has to chain a separate saveProfilePhone request (whose
        // failure used to surface as "Failed to fetch" and abort the routine
        // upsert).
        phone_number: z.string().trim().max(20).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const scheduled =
      data.scheduled_time && data.scheduled_time.length === 5
        ? `${data.scheduled_time}:00`
        : (data.scheduled_time ?? null);

    // Phone handling — atomic with the routine upsert.
    let phoneForRoutine: string | null = null;
    if (data.channel !== "in_app") {
      // 1) If the caller passed a phone in this payload, normalise + persist
      //    it to the profile (admin path, single source of truth).
      let normalisedPhone: string | null = null;
      if (data.phone_number !== undefined && data.phone_number !== null) {
        normalisedPhone = normalizePhone(data.phone_number);
        if (normalisedPhone) {
          const email = typeof context.claims.email === "string" ? context.claims.email : null;
          const { error: profErr } = await supabaseAdmin
            .from("user_profiles")
            .upsert(
              { user_id: context.userId, email, phone_number: normalisedPhone },
              { onConflict: "user_id" },
            );
          if (profErr) throwSupabaseError(profErr, "profErr");
        }
      }
      // 2) Fall back to the existing profile phone if the caller didn't send one.
      if (!normalisedPhone) {
        const { data: prof } = await context.supabase
          .from("user_profiles")
          .select("phone_number")
          .eq("user_id", context.userId)
          .maybeSingle();
        normalisedPhone = ((prof?.phone_number ?? "") as string).trim() || null;
      }
      if (!normalisedPhone) throw new Error("phone_required_for_channel");
      phoneForRoutine = normalisedPhone;
    }

    // Compute next_run_at from scheduled_time + timezone so the dispatcher
    // and the UI both have a stable "when does this fire next" timestamp.
    const nextRunAt = computeNextRunAt(scheduled, data.timezone ?? null);

    const { data: row, error } = await supabaseAdmin
      .from("agent_routines")
      .upsert(
        {
          organisation_id: organisationId,
          user_id: context.userId,
          agent_key: data.agent_key,
          routine_key: data.routine_key,
          context: data.context,
          custom_text: data.custom_text,
          context_key: data.context_key ?? null,
          channel: data.channel,
          phone_number: phoneForRoutine,
          scheduled_time: scheduled,
          timezone: data.timezone ?? null,
          status: data.status ?? "active",
          next_run_at: nextRunAt,
        } as never,
        { onConflict: "organisation_id,user_id,agent_key,routine_key" },
      )
      .select(ROUTINE_SELECT)
      .single();
    if (error) throwSupabaseError(error, "error");
    return { routine: row as unknown as AgentRoutineRow };
  });

// -------------------- agent_sessions: start / end --------------------

export const startAgentSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        routine_id: z.string().uuid().nullable().optional(),
        routine_run_id: z.string().uuid().nullable().optional(),
        agent_key: z.string().min(1).max(64).default("support_agent"),
        routine_key: z.string().min(1).max(64).nullable().optional(),
        context: supportContextSchema.default("general"),
        channel: channelSchema.default("in_app"),
        provider: z.string().max(64).nullable().optional(),
        provider_session_id: z.string().max(128).nullable().optional(),
        session_key: z.string().min(1).max(128).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();

    const sessionKey = data.session_key ?? null;

    if (sessionKey) {
      const { data: existing, error: lookupErr } = await supabaseAdmin
        .from("agent_sessions")
        .select(SESSION_SELECT)
        .eq("organisation_id", organisationId)
        .eq("user_id", context.userId)
        .eq("session_key", sessionKey)
        .maybeSingle();
      if (lookupErr) throwSupabaseError(lookupErr, "lookupErr");
      if (existing) {
        return { session: existing as unknown as AgentSessionRow, reused: true };
      }
    }

    const { data: row, error } = await supabaseAdmin
      .from("agent_sessions")
      .insert({
        organisation_id: organisationId,
        user_id: context.userId,
        routine_id: data.routine_id ?? null,
        routine_run_id: data.routine_run_id ?? null,
        agent_key: data.agent_key,
        routine_key: data.routine_key ?? null,
        context: data.context,
        channel: data.channel,
        status: "in_progress",
        provider: data.provider ?? null,
        provider_session_id: data.provider_session_id ?? null,
        session_key: sessionKey,
      } as never)
      .select(SESSION_SELECT)
      .single();
    if (error) throwSupabaseError(error, "error");
    return { session: row as unknown as AgentSessionRow, reused: false };
  });

export const endAgentSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        session_id: z.string().uuid(),
        status: z.enum(["completed", "abandoned", "failed"]).default("completed"),
        provider_session_id: z.string().max(128).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const patch: Record<string, unknown> = {
      status: data.status,
      ended_at: new Date().toISOString(),
    };
    if (data.provider_session_id !== undefined) {
      patch.provider_session_id = data.provider_session_id;
    }
    const { data: row, error } = await supabaseAdmin
      .from("agent_sessions")
      .update(patch as never)
      .eq("id", data.session_id)
      .eq("user_id", context.userId)
      .eq("organisation_id", organisationId)
      .select(SESSION_SELECT)
      .single();
    if (error) throwSupabaseError(error, "error");
    return { session: row as unknown as AgentSessionRow };
  });

// -------------------- dispatch (manual "Send now") --------------------

export const dispatchAgentRemindersNowFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const url = `${process.env.SUPABASE_URL}/functions/v1/routine-trigger`;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase env not configured");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ force: true, user_id: context.userId }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      total?: number;
      attempted?: number;
      delivered?: number;
      failed?: number;
      skipped?: number;
      error?: string;
    };
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `dispatch failed (${res.status})`);
    }
    return {
      dispatched: json.total ?? 0,
      delivered: json.delivered ?? 0,
      failed: json.failed ?? 0,
      skipped: json.skipped ?? 0,
    };
  });
