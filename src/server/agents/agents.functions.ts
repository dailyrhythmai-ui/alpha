import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { throwSupabaseError } from "@/server/features/errors";

async function requireAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "org_admin")
    .maybeSingle();
  if (error) throwSupabaseError(error, "error");
  if (!data) throw new Error("Forbidden: org_admin required");
}

export type AgentRecord = {
  id: string;
  key: string;
  name: string;
  role: string;
  provider: string;
  external_id: string | null;
  channels: string[];
  input_types: string[];
  kind: string;
  tools: string[];
  status: string;
  persona: string | null;
  tagline: string | null;
  description: string | null;
  orb_variant: string | null;
  tier: string | null;
  mode: string | null;
};

// Identity-only columns. Provider/runtime details are sourced from the
// agent_provider_links and agent_runtime_configs tables.
const SELECT_COLUMNS =
  "id, key, name, role, status, agent_type, persona_summary, tagline, description, orb_variant, tier";

type ProviderLinkRow = {
  agent_key: string;
  provider: string | null;
  external_agent_id: string | null;
  status: string;
};

type RuntimeConfigRow = {
  agent_key: string;
  primary_provider: string | null;
  runtime_mode: string | null;
  config_json: Record<string, unknown> | null;
  is_active: boolean;
};

async function loadHydrationMaps(agentKeys: string[]) {
  if (agentKeys.length === 0) {
    return {
      links: new Map<string, ProviderLinkRow>(),
      runtimes: new Map<string, RuntimeConfigRow>(),
    };
  }

  const [{ data: linkRows }, { data: runtimeRows }] = await Promise.all([
    supabaseAdmin
      .from("agent_provider_links")
      .select("agent_key, provider, external_agent_id, status")
      .in("agent_key", agentKeys)
      .is("organisation_id", null),
    supabaseAdmin
      .from("agent_runtime_configs")
      .select("agent_key, primary_provider, runtime_mode, config_json, is_active")
      .in("agent_key", agentKeys)
      .is("organisation_id", null),
  ]);

  const links = new Map<string, ProviderLinkRow>();
  for (const row of (linkRows ?? []) as ProviderLinkRow[]) {
    if (row.status === "active") links.set(row.agent_key, row);
  }
  const runtimes = new Map<string, RuntimeConfigRow>();
  for (const row of (runtimeRows ?? []) as RuntimeConfigRow[]) {
    if (row.is_active !== false) runtimes.set(row.agent_key, row);
  }
  return { links, runtimes };
}

function rowToRecord(
  row: Record<string, unknown>,
  link: ProviderLinkRow | undefined,
  runtime: RuntimeConfigRow | undefined,
): AgentRecord {
  const cfg = (runtime?.config_json ?? {}) as Record<string, unknown>;
  const channels = Array.isArray(cfg.channels) ? (cfg.channels as string[]) : [];
  const inputTypes = Array.isArray(cfg.input_types) ? (cfg.input_types as string[]) : ["text"];
  const tools = Array.isArray(cfg.tools) ? (cfg.tools as string[]) : [];
  const mode = typeof cfg.mode === "string" ? (cfg.mode as string) : null;

  // Map runtime_mode → legacy "kind" used by callers (realtime vs other).
  const runtimeMode = runtime?.runtime_mode ?? null;
  const kind = runtimeMode === "external_managed" ? "realtime" : (runtimeMode ?? "realtime");

  return {
    id: row.id as string,
    key: row.key as string,
    name: row.name as string,
    role: row.role as string,
    provider: link?.provider ?? runtime?.primary_provider ?? "elevenlabs",
    external_id: link?.external_agent_id ?? null,
    channels,
    input_types: inputTypes,
    kind,
    tools,
    status: row.status as string,
    persona: (row.persona_summary as string | null) ?? null,
    tagline: (row.tagline as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    orb_variant: (row.orb_variant as string | null) ?? null,
    tier: (row.tier as string | null) ?? null,
    mode,
  };
}

export const getAgentByRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { role: string }) => {
    if (!input?.role || typeof input.role !== "string") throw new Error("role is required");
    return { role: input.role };
  })
  .handler(async ({ data }): Promise<AgentRecord | null> => {
    const { data: row } = await supabaseAdmin
      .from("agents")
      .select(SELECT_COLUMNS)
      .eq("role", data.role)
      .maybeSingle();
    if (!row) return null;
    const key = (row as { key: string }).key;
    const { links, runtimes } = await loadHydrationMaps([key]);
    return rowToRecord(
      row as unknown as Record<string, unknown>,
      links.get(key),
      runtimes.get(key),
    );
  });

export const listAgents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<AgentRecord[]> => {
    const { data } = await supabaseAdmin.from("agents").select(SELECT_COLUMNS).order("role");
    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    const keys = rows.map((r) => r.key as string);
    const { links, runtimes } = await loadHydrationMaps(keys);
    return rows.map((r) =>
      rowToRecord(r, links.get(r.key as string), runtimes.get(r.key as string)),
    );
  });

/**
 * Returns the keys of agents whose admin status is "active". The UI uses this
 * to gate orbs/CTAs so admins can disable a whole agent without code changes
 * (just flip `public.agents.status` to anything other than "active").
 */
export const getEnabledAgentKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<string[]> => {
    const { data, error } = await supabaseAdmin
      .from("agents")
      .select("key, status")
      .eq("status", "active");
    if (error) {
      console.error("getEnabledAgentKeys failed:", error.message);
      return [];
    }
    return (data ?? []).map((row) => row.key as string);
  });

/**
 * Admin: disable an agent (reversible).
 * Sets `agents.is_active=false` and `agents.status='inactive'`, and pauses
 * every `agent_routines` row owned by that agent in the current org so the
 * dispatcher stops sending reminders.
 */
export const disableAgentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ agent_key: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const organisationId = await getCurrentOrganisationId();

    const { error: agentErr } = await supabaseAdmin
      .from("agents")
      .update({ is_active: false, status: "inactive" })
      .eq("key", data.agent_key);
    if (agentErr) throwSupabaseError(agentErr, "agentErr");

    const { error: routineErr } = await supabaseAdmin
      .from("agent_routines")
      .update({ status: "paused" })
      .eq("agent_key", data.agent_key)
      .eq("organisation_id", organisationId)
      .eq("status", "active");
    if (routineErr) throwSupabaseError(routineErr, "routineErr");

    return { ok: true };
  });

/**
 * Admin: re-enable a previously disabled agent. Routines stay paused — users
 * re-enable their own routine via the support card.
 */
export const enableAgentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ agent_key: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("agents")
      .update({ is_active: true, status: "active" })
      .eq("key", data.agent_key);
    if (error) throwSupabaseError(error, "error");
    return { ok: true };
  });

/**
 * Admin: hard-delete an agent for the current org. Calls the existing
 * `purge_agent_for_org` SQL function which removes:
 *  - all agent_question_mappings for this agent
 *  - all question_sets owned by this agent (+ items)
 *  - all agent_sessions / agent_routine_runs / agent_routines
 *  - all agent_tool_calls keyed to this agent
 * Then archives the global `agents` row.
 */
export const deleteAgentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ agent_key: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.userId);
    const organisationId = await getCurrentOrganisationId();

    const { error: rpcErr } = await supabaseAdmin.rpc("purge_agent_for_org", {
      _org_id: organisationId,
      _agent_key: data.agent_key,
    } as never);
    if (rpcErr) throwSupabaseError(rpcErr, "purge_agent_for_org");

    const { error: archiveErr } = await supabaseAdmin
      .from("agents")
      .update({ is_active: false, status: "archived" })
      .eq("key", data.agent_key);
    if (archiveErr) throwSupabaseError(archiveErr, "archiveErr");

    return { ok: true };
  });
