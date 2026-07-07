// deno-lint-ignore-file no-explicit-any
//
// Support-spine helpers for the edge-function ACTIONS registry.
//
// This module mirrors `src/server/features/agent/helpers.server.ts` for the
// Deno edge runtime. It is the ONLY place inside `supabase/functions/_shared`
// that may write to `agent_routines` or `agent_sessions`. Structured answers
// flow through `progress_logs` via the mapping-driven writers — there is no
// transcript table.
//
// Boundary rule: only the `support_agent` may invoke writes. Other agents
// (main_agent, analytics_agent, feedback_agent, onboarding_agent, …) can
// READ for context but get a clear `agent_not_authorised_for_support_writes`
// error if they attempt to mutate the spine.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const SUPPORT_OUTBOUND_CHANNELS = new Set(["sms", "whatsapp", "voice"]);

// Channels a support routine may use. Anything else is rejected.
export const SUPPORT_VALID_CHANNELS = new Set(["sms", "whatsapp", "voice", "in_app"]);

// Allow-list of valid support-routine keys. Anything else (e.g. preference
// keys like `onb_wake_up_time`) belongs in `write_user_preferences`, NOT here.
export const SUPPORT_VALID_ROUTINE_KEYS: ReadonlySet<string> = new Set([
  "support_general",
  "support_custom",
  "wake_up_checkin",
  "habit_checkin",
  "meditation_checkin",
  "wellbeing_checkin",
]);

function assertSupportRoutineShape(item: SupportRoutineInput): void {
  const key = (item.routine_key ?? "").trim();
  if (!key) {
    throw new Error(
      "routine_key_required — write_agent_routines schedules Aria check-ins (SMS / WhatsApp / voice / in_app). For settings like wake_up_time or wind_down_time, use write_user_preferences instead.",
    );
  }
  // Reject obvious preference keys masquerading as routines.
  if (
    key.startsWith("onb_") ||
    key.startsWith("prg_") ||
    key.includes("wake_up_time") ||
    key.includes("wind_down_time")
  ) {
    throw new Error(
      `routine_key_not_a_support_routine: "${key}" looks like a user preference. Use write_user_preferences (e.g. question_key="onb_wake_up_time", answer="10:00") to update settings like wake-up time or wind-down time. write_agent_routines is ONLY for scheduling Aria check-ins over SMS / WhatsApp / voice / in_app.`,
    );
  }
  if (!SUPPORT_VALID_ROUTINE_KEYS.has(key)) {
    throw new Error(
      `routine_key_not_a_support_routine: "${key}" is not a known support routine. Valid keys: ${[...SUPPORT_VALID_ROUTINE_KEYS].join(", ")}. For user settings/preferences use write_user_preferences instead.`,
    );
  }
  if (item.channel != null && !SUPPORT_VALID_CHANNELS.has(item.channel)) {
    throw new Error(
      `invalid_channel: "${item.channel}". Allowed channels for write_agent_routines: ${[...SUPPORT_VALID_CHANNELS].join(", ")}.`,
    );
  }
}

// Three-mode support contract. Must stay in sync with
// src/features/support/supportContexts.ts (SUPPORT_CONTEXTS). Edge runtime can't
// import from src/, so this is duplicated as a tiny constant.
export const SUPPORT_CONTEXTS = ["general", "custom", "reflection"] as const;
export type SupportContextValue = (typeof SUPPORT_CONTEXTS)[number];

// SMS / WhatsApp fallback copy used by `routine-trigger` when the user has not
// written their own `custom_text`. Mirrors the on-screen previews in
// `src/features/support/supportContexts.ts → SUPPORT_CONTEXT_META[ctx].defaultPrompt`.
// Edge runtime cannot import from src/, so the wording is duplicated by
// convention — keep both sides in sync when changing copy.
export const SUPPORT_CONTEXT_FALLBACK_TEXT: Record<SupportContextValue, string> = {
  general: "How are you doing today? One word or one line is enough.",
  custom: "Time for your check-in.",
  reflection:
    "Take a moment — what stood out today, and what's on your mind for tomorrow?",
};

export function supportFallbackText(context: string | null | undefined): string {
  const c = (context ?? "general") as SupportContextValue;
  return SUPPORT_CONTEXT_FALLBACK_TEXT[c] ?? SUPPORT_CONTEXT_FALLBACK_TEXT.general;
}

// Per-agent fallback copy for SMS / WhatsApp / in-app titles when the user
// has not supplied a custom_text. Keep wording in sync with on-screen copy.
export const AGENT_FALLBACK_TEXT: Record<string, string> = {
  wake_up_agent: "Good morning — time to wake up. Tap to log your wake-up.",
  habit_agent: "Habit check — have you done your habit today?",
  meditation_agent: "Meditation reminder — take a few minutes to sit.",
  wellbeing_agent: "Quick wellbeing check-in — how are you doing today?",
};

/**
 * Resolve fallback text for outbound notifications.
 * Preference: agent-specific copy > context-specific support copy.
 */
export function agentFallbackText(
  agentKey: string | null | undefined,
  context: string | null | undefined,
): string {
  if (agentKey && AGENT_FALLBACK_TEXT[agentKey]) return AGENT_FALLBACK_TEXT[agentKey];
  return supportFallbackText(context);
}

export interface SupportRoutineInput {
  routine_key: string;
  agent_key?: string | null;
  enabled?: boolean | null;
  scheduled_time?: string | null;
  channel?: string | null;
  context?: string | null;
  custom_text?: string | null;
  context_key?: string | null;
}

export interface SupportWriteCtx {
  client: SupabaseClient;
  userId: string;
  organisationId: string;
  agentKey?: string;
}

// Allow-list of agent keys permitted to WRITE agent spine tables.
export const SUPPORT_WRITE_ALLOWED_AGENTS: readonly string[] = ["support_agent"];

// Domain agents that may write ONLY their own routine rows (scoped to
// agent_key=ctx.agentKey). Support_agent above is the only spine-wide writer.
export const SELF_SCOPED_ROUTINE_WRITERS: readonly string[] = ["wake_up_agent", "habit_agent"];

function assertRoutineWriter(agentKey: string | undefined): void {
  if (
    !agentKey ||
    (!SUPPORT_WRITE_ALLOWED_AGENTS.includes(agentKey) &&
      !SELF_SCOPED_ROUTINE_WRITERS.includes(agentKey) &&
      agentKey !== "main_agent")
  ) {
    throw new Error("agent_not_authorised_for_support_writes");
  }
}

async function ensureProfilePhone(client: SupabaseClient, userId: string): Promise<void> {
  const { data: prof } = await client
    .from("user_profiles")
    .select("phone_number")
    .eq("user_id", userId)
    .maybeSingle();
  const phone = (((prof as any)?.phone_number as string | null) ?? "").trim();
  if (!phone) throw new Error("phone_required_for_channel");
}

/**
 * Read a user's support routines. Reads are open to any agent allowed by the
 * action registry — context is non-destructive.
 */
export async function readSupportRoutines(
  client: SupabaseClient,
  userId: string,
  scopeAgentKey?: string | null,
) {
  let query = client
    .from("agent_routines")
    .select(
      "id, routine_key, agent_key, context, custom_text, context_key, status, scheduled_time, channel, metadata, created_at, updated_at",
    )
    .eq("user_id", userId);
  if (scopeAgentKey) query = query.eq("agent_key", scopeAgentKey);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({ ...r, enabled: r.status === "active" }));
}

/**
 * Upsert a batch of routines. Writes are restricted to `support_agent`.
 */
export async function writeSupportRoutines(
  ctx: SupportWriteCtx,
  items: SupportRoutineInput[],
): Promise<{ written: number }> {
  assertRoutineWriter(ctx.agentKey);

  // Guardrail: reject any item whose routine_key isn't a real support routine.
  // This stops the LLM from misusing write_agent_routines for preferences like
  // onb_wake_up_time (which belong in write_user_preferences).
  for (const item of items) {
    assertSupportRoutineShape(item);
  }

  // Self-scoped writers (e.g. wake_up_agent) may only mutate rows under their
  // own agent_key. Force it server-side regardless of what the agent passed.
  const isSelfScoped =
    !!ctx.agentKey && SELF_SCOPED_ROUTINE_WRITERS.includes(ctx.agentKey);

  // main_agent (Aria) shares the support spine identity but must NOT mutate
  // first-class domain agents' routines (wake_up, habit, meditation,
  // wellbeing). Force every row written by Aria to agent_key=support_agent,
  // and reject calls that explicitly target another agent.
  if (ctx.agentKey === "main_agent") {
    for (const item of items) {
      const target = item.agent_key ?? "support_agent";
      if (target !== "support_agent") {
        throw new Error("main_agent_can_only_write_support_routines");
      }
    }
  }

  const needsPhone = items.some((i) => i.channel && SUPPORT_OUTBOUND_CHANNELS.has(i.channel));
  if (needsPhone) await ensureProfilePhone(ctx.client, ctx.userId);

  // Stamp every routine with the user's profile timezone so the cron
  // scheduler always has a usable IANA zone (matches the TanStack server
  // path in src/server/features/agent/helpers.server.ts).
  const { data: profile } = await ctx.client
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  const profileTz = (profile as { timezone?: string | null } | null)?.timezone ?? null;

  const rows = items.map((item) => ({
    user_id: ctx.userId,
    organisation_id: ctx.organisationId,
    routine_key: item.routine_key,
    agent_key: isSelfScoped
      ? (ctx.agentKey as string)
      : ctx.agentKey === "main_agent"
        ? "support_agent"
        : (item.agent_key ?? "support_agent"),
    context: item.context ?? "general",
    custom_text: item.custom_text ?? null,
    context_key: item.context_key ?? null,
    status: (item.enabled ?? true) ? "active" : "inactive",
    scheduled_time: item.scheduled_time ?? null,
    channel: item.channel ?? "in_app",
    timezone: profileTz,
  }));

  const { error } = await ctx.client
    .from("agent_routines")
    .upsert(rows, { onConflict: "organisation_id,user_id,agent_key,routine_key" });
  if (error) throw new Error(error.message);
  return { written: rows.length };
}

/**
 * Resolve a routine for log writes — by id (validated for ownership) or by
 * picking the user's first active routine.
 */
export async function resolveOwnedRoutine(
  admin: SupabaseClient,
  ctx: { userId: string; organisationId: string },
  supportRoutineId: string | null | undefined,
) {
  const cols = "id, agent_key, routine_key, context, custom_text, context_key, channel";
  if (supportRoutineId) {
    const { data, error } = await admin
      .from("agent_routines")
      .select(cols)
      .eq("id", supportRoutineId)
      .eq("user_id", ctx.userId)
      .eq("organisation_id", ctx.organisationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }
  const { data, error } = await admin
    .from("agent_routines")
    .select(cols)
    .eq("user_id", ctx.userId)
    .eq("organisation_id", ctx.organisationId)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Open a new support_session row (admin-scoped — sessions cross RLS layers).
 */
export async function openSupportSession(
  admin: SupabaseClient,
  ctx: { userId: string; organisationId: string },
  routine: any,
  channel: string,
): Promise<string> {
  const { data, error } = await admin
    .from("agent_sessions")
    .insert({
      organisation_id: ctx.organisationId,
      user_id: ctx.userId,
      routine_id: routine.id,
      agent_key: routine.agent_key,
      routine_key: routine.routine_key,
      context: routine.context,
      channel,
      status: "in_progress",
    } as never)
    .select("id")
    .single();
  if (error) throw new Error(`open support session: ${error.message}`);
  return (data as any).id as string;
}
