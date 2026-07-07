/**
 * Cross-feature helpers for the agent spine.
 *
 * The only place outside `src/server/features/agent/*` allowed to mutate
 * agent spine tables. Used by onboarding completion + profile QuickEdit save.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { computeNextRunAt } from "./schedule.server";
import { throwSupabaseError } from "@/server/features/errors";

type DbClient = SupabaseClient<Database>;

export interface AgentRoutineSeed {
  routine_key: string;
  agent_key?: string | null;
  enabled?: boolean;
  scheduled_time?: string | null;
  channel?: string | null;
  /** Topic chip the user picked (general / custom). */
  context?: string | null;
  /** Optional user-written text. Only persisted when non-empty. */
  custom_text?: string | null;
}

interface UpsertCtx {
  client: DbClient;
  userId: string;
  organisationId: string;
}

/**
 * Bulk-upsert agent routines as part of another feature's write.
 * Keyed by (organisation_id, user_id, agent_key, routine_key).
 */
export async function upsertAgentRoutineSeeds(
  ctx: UpsertCtx,
  seeds: AgentRoutineSeed[],
): Promise<void> {
  if (!seeds.length) return;

  // Pull the user's profile timezone so every routine row is stamped with the
  // canonical zone. routine-trigger reads `agent_routines.timezone` first
  // and only falls back to user_profiles when missing — keeping these in sync
  // means we never schedule against a stale or absent zone.
  const { data: profile } = await ctx.client
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  const profileTz = (profile?.timezone ?? null) as string | null;

  const rows = seeds.map((s) => {
    const customText = typeof s.custom_text === "string" ? s.custom_text.trim() : "";
    const scheduled =
      s.scheduled_time && s.scheduled_time.length === 5
        ? `${s.scheduled_time}:00`
        : (s.scheduled_time ?? null);
    const row: Record<string, unknown> = {
      user_id: ctx.userId,
      organisation_id: ctx.organisationId,
      routine_key: s.routine_key,
      agent_key: s.agent_key ?? "support_agent",
      context: s.context ?? "general",
      status: (s.enabled ?? true) ? "active" : "inactive",
      scheduled_time: scheduled,
      channel: s.channel ?? "in_app",
      timezone: profileTz,
      next_run_at: computeNextRunAt(scheduled, profileTz),
    };
    if (customText) row.custom_text = customText;
    return row;
  });

  const { error } = await ctx.client.from("agent_routines").upsert(rows as never, {
    onConflict: "organisation_id,user_id,agent_key,routine_key",
  });
  if (error) throwSupabaseError(error, "error");
}

/**
 * Cascading delete of all agent-spine rows owned by a user. Used by
 * `deleteAccount`.
 */
export async function purgeAgentDataForUser(userId: string): Promise<void> {
  await Promise.all([
    supabaseAdmin.from("agent_sessions").delete().eq("user_id", userId),
    supabaseAdmin.from("agent_routine_runs").delete().eq("user_id", userId),
    supabaseAdmin.from("agent_routines").delete().eq("user_id", userId),
  ]);
}
