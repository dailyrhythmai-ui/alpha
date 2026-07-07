// deno-lint-ignore-file no-explicit-any
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { z } from "https://esm.sh/zod@3.23.8";
import {
  readSupportRoutines,
  writeSupportRoutines,
} from "./actions.agent.ts";
import {
  readAgentOwnedQuestions,
  pickTimeWindow,
  localHourInZone,
  setKeyForWindow,
  SUPPORT_TAIL_SET_KEY,
} from "./actions.agent.support.ts";
import {
  todayIsoInZone,
  resolveUserTimezone,
  shiftIsoDate,
  parseAtToDate,
  localDateIsoForDate,
} from "./local-date.ts";
import {
  estimateMealKcal,
  estimateActivityKcal,
  estimateWaterGlasses,
} from "./ai-estimate.ts";
import { sanitizePhone } from "./phone.ts";
import { kickAnalyticsRefresh } from "./analytics/kick.ts";

/**
 * Single source of truth for all agent + app data actions.
 * Adding a new tool = one entry in ACTIONS plus (optionally) listing it in
 * an agent's allowedAgents.
 *
 * Surfaces:
 *   - "app"   — invoked from web/Expo via the JWT-authenticated app-data fn.
 *               Handler runs against an RLS-scoped client; user_id from JWT.
 *   - "voice" — invoked by ElevenLabs via agent-tool-handler.
 *               Handler runs with the service-role client; user_id supplied
 *               by the caller and validated up-front.
 */

export type Surface = "app" | "voice";
export type AuditLevel = "always" | "errors_only" | "never";

export interface ActionContext {
  client: SupabaseClient;
  userId: string;
  organisationId: string;
  surface: Surface;
  agentKey?: string;
}

export interface ActionDefinition<TInput = any, TOutput = any> {
  inputSchema: z.ZodType<TInput>;
  allowedAgents: string[];
  allowedSurfaces: "*" | Surface[];
  auditLevel: AuditLevel;
  handler: (ctx: ActionContext, input: TInput) => Promise<TOutput>;
}

/* ============================================================ helpers ===== */

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

export function userScopedClient(authHeader: string): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
    {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    },
  );
}

let cachedOrgId: string | null = null;
export async function resolveOrganisationId(admin: SupabaseClient): Promise<string> {
  if (cachedOrgId) return cachedOrgId;
  const { data, error } = await admin
    .from("organisations")
    .select("id")
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data?.id) throw new Error("No active organisation found");
  cachedOrgId = data.id;
  return data.id;
}

export async function writeAudit(
  admin: SupabaseClient,
  params: { user_id: string; event_type: string; payload: Record<string, unknown> },
): Promise<void> {
  await admin.from("audit_log").insert({
    user_id: params.user_id,
    event_type: params.event_type,
    payload: params.payload,
  });
}

/* ---- agent-side per-entry log helper (food / activity) ---- */

/**
 * Clamp a user-stated `at` Date to never-future and within last 14 days.
 * Protects against agent hallucinations and bad clocks.
 */
function clampAtToWindow(d: Date): Date {
  const now = Date.now();
  const t = d.getTime();
  if (t > now) return new Date(now);
  const minT = now - 14 * 24 * 60 * 60 * 1000;
  if (t < minT) return new Date(minT);
  return d;
}

interface StoredEntry {
  id?: string;
  amount: number;
  note?: string | null;
  label?: string | null;
  meta?: Record<string, unknown> | null;
  at: string;
}

function genId(): string {
  // Crypto.randomUUID is available in the Deno edge runtime.
  // deno-lint-ignore no-explicit-any
  return (
    (globalThis as any).crypto?.randomUUID?.() ??
    `e-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
}

/**
 * Shared write path for the per-entry agent tools (`log_food_entry` /
 * `log_activity_entry`). Loads the wellbeing question set + question, reads
 * the existing day row, merges `metadata.entries[]`, recomputes the total,
 * and upserts. Returns the resulting row stats.
 */
async function writeWellbeingEntry(
  ctx: ActionContext,
  args: {
    questionKey: "prg_meal_kcal" | "prg_activity_kcal" | "prg_water_glasses";
    op: "add" | "update" | "delete" | "set";
    entryId?: string | null;
    amount?: number | null;
    label?: string | null;
    meta?: Record<string, unknown> | null;
    at?: string | null;
    tz?: string | null;
  },
): Promise<{
  success: true;
  total: number;
  previous: number;
  log_date: string;
  entry_id: string | null;
}> {
  const admin = adminClient();

  // Resolve question set + question (wellbeing_daily / progress page).
  const { data: qSet, error: qSetErr } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", "wellbeing_daily")
    .eq("status", "active")
    .maybeSingle();
  if (qSetErr) throw new Error(qSetErr.message);
  if (!qSet) throw new Error("Wellbeing feature is not enabled.");

  const { data: q, error: qErr } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, output_mapping, metadata")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", args.questionKey)
    .eq("status", "active")
    .maybeSingle();
  if (qErr) throw new Error(qErr.message);
  if (!q) throw new Error(`Wellbeing question ${args.questionKey} not in active set.`);

  // Resolve `at` -> log_date in user's local zone.
  const zone = await resolveUserTimezone(admin, ctx.userId, args.tz ?? null);
  const atDateRaw = parseAtToDate(args.at ?? null, zone);
  const safeAt = atDateRaw ? clampAtToWindow(atDateRaw) : new Date();
  const log_date = args.at ? localDateIsoForDate(safeAt, zone) : todayIsoInZone(zone);

  // Read existing day row.
  const { data: existing } = await admin
    .from("progress_logs")
    .select("answer, metadata, created_at")
    .eq("user_id", ctx.userId)
    .eq("question_key", args.questionKey)
    .eq("log_date", log_date)
    .maybeSingle();

  const prevAnswer = (existing as { answer?: unknown } | null)?.answer;
  const prev = typeof prevAnswer === "number" ? prevAnswer : Number(prevAnswer);
  const previous = Number.isFinite(prev) ? prev : 0;

  const prevMeta = ((existing as { metadata?: Record<string, unknown> } | null)?.metadata ??
    {}) as Record<string, unknown>;
  const rawEntries: StoredEntry[] = Array.isArray(prevMeta.entries)
    ? (prevMeta.entries as StoredEntry[])
    : [];
  // Backfill: if there's a total but no entries, synthesize one so update/delete work.
  const prevEntries: StoredEntry[] =
    rawEntries.length === 0 && previous > 0
      ? [
          {
            id: genId(),
            amount: previous,
            note: null,
            label: null,
            meta: null,
            at:
              (existing as { created_at?: string } | null)?.created_at ?? new Date().toISOString(),
          },
        ]
      : rawEntries.map((e) => (e.id ? e : { ...e, id: genId() }));

  let nextEntries: StoredEntry[];
  let entry_id: string | null = null;
  if (args.op === "add") {
    if (args.amount == null || !Number.isFinite(args.amount)) {
      throw new Error("amount required for add");
    }
    const id = genId();
    nextEntries = [
      ...prevEntries,
      {
        id,
        amount: args.amount,
        note: args.label ?? null,
        label: args.label ?? null,
        meta: args.meta ?? null,
        at: safeAt.toISOString(),
      },
    ].slice(-50);
    entry_id = id;
  } else if (args.op === "set") {
    if (args.amount == null || !Number.isFinite(args.amount)) {
      throw new Error("amount required for set");
    }
    const id = genId();
    nextEntries = [
      {
        id,
        amount: args.amount,
        note: args.label ?? null,
        label: args.label ?? null,
        meta: args.meta ?? null,
        at: safeAt.toISOString(),
      },
    ];
    entry_id = id;
  } else if (args.op === "update") {
    if (!args.entryId) throw new Error("entry_id required for update");
    const idx = prevEntries.findIndex((e) => e.id === args.entryId);
    if (idx < 0) throw new Error("Entry not found");
    nextEntries = prevEntries.slice();
    nextEntries[idx] = {
      ...nextEntries[idx],
      amount:
        args.amount != null && Number.isFinite(args.amount) ? args.amount : nextEntries[idx].amount,
      label: args.label ?? nextEntries[idx].label ?? null,
      note: args.label ?? nextEntries[idx].note ?? null,
      meta: args.meta ?? nextEntries[idx].meta ?? null,
      at: args.at ? safeAt.toISOString() : nextEntries[idx].at,
    };
    entry_id = args.entryId;
  } else {
    if (!args.entryId) throw new Error("entry_id required for delete");
    nextEntries = prevEntries.filter((e) => e.id !== args.entryId);
    if (nextEntries.length === prevEntries.length) throw new Error("Entry not found");
    entry_id = args.entryId;
  }

  const sumNext = nextEntries.reduce(
    (s, e) => s + (Number.isFinite(e.amount) ? Number(e.amount) : 0),
    0,
  );
  const next = Math.max(0, Math.round(sumNext * 100) / 100);

  // deno-lint-ignore no-explicit-any
  const row: any = {
    user_id: ctx.userId,
    organisation_id: ctx.organisationId,
    question_set_id: (qSet as { id: string }).id,
    question_set_key: (qSet as { key: string }).key,
    question_set_version: (qSet as { version: number }).version,
    question_definition_id: (q as { id: string }).id,
    question_key: (q as { key: string }).key,
    question_version: 1,
    question_prompt_snapshot: (q as { prompt: string }).prompt,
    log_date,
    surface_key: "wellbeing_page",
    section:
      typeof (q as { metadata?: Record<string, unknown> }).metadata?.section === "string"
        ? (q as { metadata: Record<string, unknown> }).metadata.section
        : null,
    field: (q as { output_mapping?: { field?: string | null } }).output_mapping?.field ?? null,
    response_type: (q as { response_type: string }).response_type,
    answer: next as unknown,
    source: "agent",
    metadata: { ...prevMeta, entries: nextEntries, agent_key: ctx.agentKey ?? null, channel: ctx.surface ?? "voice" },
  };

  const { error } = await admin
    .from("progress_logs")
    .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
  if (error) throw new Error(`progress_upsert: ${error.message}`);

  return { success: true, total: next, previous, log_date, entry_id };
}

/**
 * Shared write path for `log_mood_checkin`. Mirrors the TanStack
 * `logMoodCheckin` server fn: appends to `metadata.entries[]` and
 * re-aggregates the day's `prg_mood_status` value.
 */
async function writeMoodCheckin(
  ctx: ActionContext,
  args: { value: "good" | "okay" | "bad"; at?: string | null; tz?: string | null },
): Promise<{ success: true; log_date: string; value: "good" | "okay" | "bad"; count: number }> {
  const admin = adminClient();

  const { data: qSet } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("organisation_id", ctx.organisationId)
    .eq("surface_key", "progress_page")
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!qSet) throw new Error("Progress feature is not enabled.");

  const { data: q } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, output_mapping, metadata")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", "prg_mood_status")
    .eq("status", "active")
    .maybeSingle();
  if (!q) throw new Error("Mood question not in active set.");

  const zone = await resolveUserTimezone(admin, ctx.userId, args.tz ?? null);
  const atDateRaw = parseAtToDate(args.at ?? null, zone);
  const safeAt = atDateRaw ? clampAtToWindow(atDateRaw) : new Date();
  const log_date = args.at ? localDateIsoForDate(safeAt, zone) : todayIsoInZone(zone);

  const { data: existing } = await admin
    .from("progress_logs")
    .select("answer, metadata")
    .eq("user_id", ctx.userId)
    .eq("question_key", "prg_mood_status")
    .eq("log_date", log_date)
    .maybeSingle();

  const prevMeta = ((existing as { metadata?: Record<string, unknown> } | null)?.metadata ??
    {}) as Record<string, unknown>;
  const prevEntries = Array.isArray(prevMeta.entries)
    ? (prevMeta.entries as Array<{ value: string; at: string }>)
    : [];
  const overridden = prevMeta.overridden === true;
  const nextEntries = [...prevEntries, { value: args.value, at: safeAt.toISOString() }].slice(-100);

  function aggregate(entries: Array<{ value: string; at: string }>): "good" | "okay" | "bad" {
    const counts: Record<string, number> = { good: 0, okay: 0, bad: 0 };
    for (const e of entries) if (e.value in counts) counts[e.value] += 1;
    const max = Math.max(counts.good, counts.okay, counts.bad);
    const tied = (["good", "okay", "bad"] as const).filter((k) => counts[k] === max);
    if (tied.length === 1) return tied[0];
    for (let i = entries.length - 1; i >= 0; i--) {
      const v = entries[i].value as "good" | "okay" | "bad";
      if (tied.includes(v)) return v;
    }
    return "okay";
  }

  const prevAnswer = (existing as { answer?: unknown } | null)?.answer;
  const nextAnswer: "good" | "okay" | "bad" = overridden
    ? prevAnswer === "good" || prevAnswer === "okay" || prevAnswer === "bad"
      ? prevAnswer
      : args.value
    : aggregate(nextEntries);

  const nextMeta: Record<string, unknown> = { ...prevMeta, entries: nextEntries };
  if (!overridden) nextMeta.source = "checkins_aggregate";

  // deno-lint-ignore no-explicit-any
  const row: any = {
    user_id: ctx.userId,
    organisation_id: ctx.organisationId,
    question_set_id: (qSet as { id: string }).id,
    question_set_key: (qSet as { key: string }).key,
    question_set_version: (qSet as { version: number }).version,
    question_definition_id: (q as { id: string }).id,
    question_key: (q as { key: string }).key,
    question_version: 1,
    question_prompt_snapshot: (q as { prompt: string }).prompt,
    log_date,
    surface_key: "home_mood_now",
    section:
      typeof (q as { metadata?: Record<string, unknown> }).metadata?.section === "string"
        ? (q as { metadata: Record<string, unknown> }).metadata.section
        : null,
    field: (q as { output_mapping?: { field?: string | null } }).output_mapping?.field ?? null,
    response_type: (q as { response_type: string }).response_type,
    answer: nextAnswer as unknown,
    source: "agent",
    metadata: { ...nextMeta, agent_key: ctx.agentKey ?? null, channel: ctx.surface ?? "voice" },
  };

  const { error } = await admin
    .from("progress_logs")
    .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
  if (error) throw new Error(`mood_upsert: ${error.message}`);

  return { success: true, log_date, value: nextAnswer, count: nextEntries.length };
}

/* ---- Aria → wellbeing bridge --------------------------------------------- */
/**
 * Mirror Aria's `prg_*` wellbeing answers into the `*_logged` rows that the
 * Hydration / Nutrition / Activity / Mood cards on /progress actually read.
 *
 * Aria writes to `progress_daily_v1` keys (numeric or text-with-ai_estimate).
 * The cards read entry lists from `prg_water_glasses`, `prg_meal_kcal`,
 * `prg_activity_kcal` and `prg_mood_tags.metadata.entries`. Without a
 * bridge the header totals reflect Aria's writes (read_wellbeing_today
 * already unions them) but the visible entry lists stay empty.
 *
 * Strategy: for each Aria-touched key, REPLACE all previously-mirrored
 * entries (tagged `meta.via_aria=true`) on the matching `*_logged` row with
 * a fresh set derived from the current Aria state. Manual entries (no
 * `via_aria` flag) are preserved. Best-effort — failures don't abort the
 * primary `write_progress_logs` insert.
 */
async function replaceAriaWellbeingEntries(
  ctx: ActionContext,
  args: {
    questionKey: "prg_water_glasses" | "prg_meal_kcal" | "prg_activity_kcal";
    log_date: string;
    newAriaEntries: StoredEntry[];
  },
): Promise<void> {
  const admin = adminClient();
  const { data: qSet } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", "wellbeing_daily")
    .eq("status", "active")
    .maybeSingle();
  if (!qSet) return;
  const { data: q } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, output_mapping, metadata")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", args.questionKey)
    .eq("status", "active")
    .maybeSingle();
  if (!q) return;

  const { data: existing } = await admin
    .from("progress_logs")
    .select("answer, metadata, created_at")
    .eq("user_id", ctx.userId)
    .eq("question_key", args.questionKey)
    .eq("log_date", args.log_date)
    .maybeSingle();

  const prevMeta = ((existing as { metadata?: Record<string, unknown> } | null)?.metadata ??
    {}) as Record<string, unknown>;
  const prevAnswer = (existing as { answer?: unknown } | null)?.answer;
  const prevTotal = typeof prevAnswer === "number" ? prevAnswer : Number(prevAnswer);
  const rawEntries: StoredEntry[] = Array.isArray(prevMeta.entries)
    ? (prevMeta.entries as StoredEntry[])
    : [];

  // Preserve manual entries; strip any prior Aria-mirrored entries.
  const manualEntries = rawEntries.filter(
    (e) => !(e && typeof e.meta === "object" && e.meta && (e.meta as any).via_aria === true),
  );
  // Backfill: if there was a non-zero total but no entry rows, treat that
  // legacy total as a single manual entry so we don't silently erase it.
  const seededManual: StoredEntry[] =
    manualEntries.length === 0 && Number.isFinite(prevTotal) && prevTotal > 0
      ? [
          {
            id: genId(),
            amount: prevTotal,
            note: null,
            label: null,
            meta: null,
            at:
              (existing as { created_at?: string } | null)?.created_at ??
              new Date().toISOString(),
          },
        ]
      : manualEntries.map((e) => (e.id ? e : { ...e, id: genId() }));

  const taggedAria = args.newAriaEntries.map((e) => ({
    id: e.id ?? genId(),
    amount: e.amount,
    note: e.note ?? null,
    label: e.label ?? null,
    meta: { ...(e.meta ?? {}), via_aria: true },
    at: e.at,
  }));

  const nextEntries = [...seededManual, ...taggedAria].slice(-50);
  const sumNext = nextEntries.reduce(
    (s, e) => s + (Number.isFinite(e.amount) ? Number(e.amount) : 0),
    0,
  );
  const nextTotal = Math.max(0, Math.round(sumNext * 100) / 100);

  const row: any = {
    user_id: ctx.userId,
    organisation_id: ctx.organisationId,
    question_set_id: (qSet as { id: string }).id,
    question_set_key: (qSet as { key: string }).key,
    question_set_version: (qSet as { version: number }).version,
    question_definition_id: (q as { id: string }).id,
    question_key: (q as { key: string }).key,
    question_version: 1,
    question_prompt_snapshot: (q as { prompt: string }).prompt,
    log_date: args.log_date,
    surface_key: "wellbeing_page",
    section:
      typeof (q as { metadata?: Record<string, unknown> }).metadata?.section === "string"
        ? (q as { metadata: Record<string, unknown> }).metadata.section
        : null,
    field: (q as { output_mapping?: { field?: string | null } }).output_mapping?.field ?? null,
    response_type: (q as { response_type: string }).response_type,
    answer: nextTotal as unknown,
    source: "agent",
    metadata: {
      ...prevMeta,
      entries: nextEntries,
      agent_key: ctx.agentKey ?? null,
      channel: ctx.surface ?? "voice",
    },
  };

  const { error } = await admin
    .from("progress_logs")
    .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
  if (error) throw new Error(`aria_bridge_${args.questionKey}: ${error.message}`);
}

async function replaceAriaMoodTagEntries(
  ctx: ActionContext,
  args: { log_date: string; tags: string[] },
): Promise<void> {
  const admin = adminClient();
  const { data: qSet } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("organisation_id", ctx.organisationId)
    .eq("surface_key", "progress_page")
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!qSet) return;
  const { data: q } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, output_mapping, metadata")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", "prg_mood_tags")
    .eq("status", "active")
    .maybeSingle();
  if (!q) return;

  const { data: existing } = await admin
    .from("progress_logs")
    .select("answer, metadata")
    .eq("user_id", ctx.userId)
    .eq("question_key", "prg_mood_tags")
    .eq("log_date", args.log_date)
    .maybeSingle();

  const prevMeta = ((existing as { metadata?: Record<string, unknown> } | null)?.metadata ??
    {}) as Record<string, unknown>;
  const rawEntries: Array<{ tag: string; at: string; via_aria?: boolean }> = Array.isArray(
    prevMeta.entries,
  )
    ? (prevMeta.entries as Array<{ tag: string; at: string; via_aria?: boolean }>)
    : [];
  const manualEntries = rawEntries.filter((e) => e && e.via_aria !== true);

  // Spread Aria taps slightly so the UI doesn't collapse identical timestamps.
  const now = Date.now();
  const ariaTaps = args.tags.map((tag, i) => ({
    tag,
    at: new Date(now - (args.tags.length - 1 - i) * 1000).toISOString(),
    via_aria: true,
  }));
  const nextEntries = [...manualEntries, ...ariaTaps].slice(-200);

  const seen = new Set<string>();
  const uniqueTags: string[] = [];
  for (const e of nextEntries) {
    if (!seen.has(e.tag)) {
      seen.add(e.tag);
      uniqueTags.push(e.tag);
    }
  }

  const row: any = {
    user_id: ctx.userId,
    organisation_id: ctx.organisationId,
    question_set_id: (qSet as { id: string }).id,
    question_set_key: (qSet as { key: string }).key,
    question_set_version: (qSet as { version: number }).version,
    question_definition_id: (q as { id: string }).id,
    question_key: (q as { key: string }).key,
    question_version: 1,
    question_prompt_snapshot: (q as { prompt: string }).prompt,
    log_date: args.log_date,
    surface_key: "home_mood_now",
    section:
      typeof (q as { metadata?: Record<string, unknown> }).metadata?.section === "string"
        ? (q as { metadata: Record<string, unknown> }).metadata.section
        : null,
    field: (q as { output_mapping?: { field?: string | null } }).output_mapping?.field ?? null,
    response_type: (q as { response_type: string }).response_type,
    answer: uniqueTags as unknown,
    source: "agent",
    metadata: {
      ...prevMeta,
      entries: nextEntries,
      agent_key: ctx.agentKey ?? null,
      channel: ctx.surface ?? "voice",
    },
  };

  const { error } = await admin
    .from("progress_logs")
    .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
  if (error) throw new Error(`aria_bridge_prg_mood_tags: ${error.message}`);
}

/**
 * Build & dispatch the bridge based on the enriched entries Aria wrote.
 * Best-effort — caught at call site so mirror failures don't fail the main
 * write_progress_logs upsert.
 */
async function mirrorAriaToWellbeing(
  ctx: ActionContext,
  entries: Array<{
    question_key: string;
    value: unknown;
    metadata?: Record<string, unknown>;
  }>,
  log_date: string,
): Promise<void> {
  let glassesTotal = 0;
  let sawGlasses = false;
  let foodKcal: number | null = null;
  let foodLabel: string | null = null;
  let activityKcal: number | null = null;
  let activityMinutes: number | null = null;
  let activityLabel: string | null = null;
  let moodTags: string[] | null = null;

  for (const e of entries) {
    if (e.question_key === "prg_water_glasses") {
      const n = typeof e.value === "number" ? e.value : Number(e.value);
      if (Number.isFinite(n) && n > 0) {
        glassesTotal += n;
        sawGlasses = true;
      }
    } else if (e.question_key === "prg_water_text") {
      const ai = (e.metadata?.ai_estimate as { glasses?: unknown } | undefined)?.glasses;
      const n = typeof ai === "number" ? ai : Number(ai);
      if (Number.isFinite(n) && n > 0) {
        glassesTotal += n;
        sawGlasses = true;
      }
    } else if (e.question_key === "prg_meal_text") {
      const ai = e.metadata?.ai_estimate as
        | { kcal?: unknown; items?: unknown }
        | undefined;
      const kcal = typeof ai?.kcal === "number" ? ai.kcal : Number(ai?.kcal);
      if (Number.isFinite(kcal) && kcal > 0) {
        foodKcal = kcal;
        const items = Array.isArray(ai?.items) ? ai!.items : null;
        const firstItem =
          items && typeof items[0] === "string" ? (items[0] as string) : null;
        const fromText =
          typeof e.value === "string" && e.value.trim().length > 0
            ? e.value.replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 80)
            : null;
        foodLabel = firstItem ?? fromText;
      }
    } else if (e.question_key === "prg_activity_text") {
      const ai = e.metadata?.ai_estimate as
        | { kcal?: unknown; minutes?: unknown; type?: unknown }
        | undefined;
      const metaMinutes = (e.metadata as { minutes?: unknown } | undefined)?.minutes;
      const metaLabel = (e.metadata as { label?: unknown } | undefined)?.label;
      const kcal = typeof ai?.kcal === "number" ? ai.kcal : Number(ai?.kcal);
      if (Number.isFinite(kcal) && kcal > 0) {
        activityKcal = kcal;
        const min =
          typeof metaMinutes === "number"
            ? metaMinutes
            : typeof ai?.minutes === "number"
              ? ai.minutes
              : null;
        activityMinutes = typeof min === "number" && Number.isFinite(min) ? min : null;
        const fromText =
          typeof e.value === "string" && e.value.trim().length > 0
            ? e.value.replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 80)
            : null;
        activityLabel =
          (typeof metaLabel === "string" ? metaLabel : null) ??
          (typeof ai?.type === "string" ? ai.type : null) ??
          fromText;
      }
    } else if (e.question_key === "prg_mood_tags") {
      if (Array.isArray(e.value)) {
        moodTags = (e.value as unknown[]).filter(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        );
      }
    }
  }

  const tasks: Array<Promise<unknown>> = [];
  const now = Date.now();

  if (sawGlasses) {
    const count = Math.max(0, Math.round(glassesTotal));
    const entries: StoredEntry[] = Array.from({ length: count }).map((_, i) => ({
      id: genId(),
      amount: 1,
      note: null,
      label: null,
      meta: null,
      // Spread chips across the last `count` minutes so the time-of-day
      // axis isn't a single dot — purely cosmetic.
      at: new Date(now - (count - 1 - i) * 60_000).toISOString(),
    }));
    tasks.push(
      replaceAriaWellbeingEntries(ctx, {
        questionKey: "prg_water_glasses",
        log_date,
        newAriaEntries: entries,
      }),
    );
  }

  if (foodKcal != null) {
    tasks.push(
      replaceAriaWellbeingEntries(ctx, {
        questionKey: "prg_meal_kcal",
        log_date,
        newAriaEntries: [
          {
            id: genId(),
            amount: foodKcal,
            note: foodLabel,
            label: foodLabel,
            meta: foodLabel ? { name: foodLabel } : null,
            at: new Date(now).toISOString(),
          },
        ],
      }),
    );
  }

  if (activityKcal != null) {
    tasks.push(
      replaceAriaWellbeingEntries(ctx, {
        questionKey: "prg_activity_kcal",
        log_date,
        newAriaEntries: [
          {
            id: genId(),
            amount: activityKcal,
            note: activityLabel,
            label: activityLabel,
            meta: {
              ...(activityLabel ? { name: activityLabel } : {}),
              ...(activityMinutes != null ? { minutes: activityMinutes } : {}),
            },
            at: new Date(now).toISOString(),
          },
        ],
      }),
    );
  }

  if (moodTags && moodTags.length > 0) {
    tasks.push(replaceAriaMoodTagEntries(ctx, { log_date, tags: moodTags }));
  }

  await Promise.allSettled(tasks);
}

// `todayISO()` was UTC-only; replaced by `todayIsoInZone(tz)` from
// ./local-date.ts. Use that everywhere a `log_date` is computed.

/* --------------------------- free-text helpers --------------------------- */
// Mirrors src/server/features/progress.append.ts — keep in sync.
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
function isFreeText(rt: string | null | undefined): boolean {
  if (!rt) return false;
  return FREE_TEXT_TYPES.has(String(rt).toLowerCase().replace(/[\s-]/g, "_"));
}
function coerceToText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  try {
    return String(v);
  } catch {
    return "";
  }
}
function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
const AGENT_TAG: Record<string, string> = {
  main_agent: "aria",
  meditation_agent: "mira",
  wellbeing_agent: "ellen",
  wake_up_agent: "dawn",
  support_agent: "support",
  habit_agent: "habit",
};
function agentTagFor(agentKey: string | undefined | null): string {
  if (!agentKey) return "agent";
  return AGENT_TAG[agentKey] ?? agentKey.replace(/_agent$/, "");
}
function formatTaggedChunk(
  source: string,
  text: string,
  now: Date = new Date(),
  tagOverride?: string,
): string {
  const tag = tagOverride ?? (source === "voice" ? "aria" : "manual");
  return `[${tag} ${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}] ${text.trim()}`;
}
function mergeFreeText(existing: unknown, chunk: string): string {
  const prev = coerceToText(existing).trim();
  if (!prev) return chunk;
  // Dedup: if the most recent chunk already contains the same body
  // (ignoring the [tag HH:MM] prefix and trailing whitespace), drop
  // the new one. Stops the post-call reconciler from doubling-up
  // entries that Aria already wrote live in the same minute.
  const lastChunk = prev.split(/\n\n/).pop() ?? "";
  const bodyOf = (s: string) => s.replace(/^\[[^\]]+\]\s*/, "").trim();
  if (bodyOf(lastChunk) === bodyOf(chunk)) return prev;
  return `${prev}\n\n${chunk}`;
}

/* --------------------- shared reflection-append helper -------------------- */
/**
 * Append a tagged chunk to today's `prg_reflection_summary` row.
 * Shared by:
 *   - the legacy `append_reflection` action (kept for ElevenLabs back-compat)
 *   - every per-agent batch writer (`write_<agent>_answers`) when their
 *     optional top-level `reflection` field is present.
 * The tag is derived from `ctx.agentKey` (mira / dawn / ellen / aria / …).
 */
async function appendReflectionChunk(
  ctx: {
    client: ReturnType<typeof adminClient>;
    userId: string;
    organisationId: string;
    agentKey: string;
    surface: string;
  },
  args: { text: string; log_date?: string | null; tz?: string | null },
): Promise<{ success: true; tag: string; log_date: string; length: number }> {
  const admin = adminClient();

  const { data: q, error: qErr } = await admin
    .from("question_definitions")
    .select("id, key, prompt, response_type, output_mapping, metadata")
    .eq("organisation_id", ctx.organisationId)
    .eq("key", "prg_reflection_summary")
    .eq("status", "active")
    .maybeSingle();
  if (qErr) throw new Error(qErr.message);
  if (!q) throw new Error("Reflection question not enabled for this organisation.");

  const { data: qsi } = await admin
    .from("question_set_items")
    .select("question_set_id")
    .eq("question_id", q.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (!qsi?.question_set_id) throw new Error("Reflection question is not in any active set.");

  const { data: qSet, error: qSetErr } = await admin
    .from("question_sets")
    .select("id, key, version")
    .eq("id", qsi.question_set_id)
    .maybeSingle();
  if (qSetErr) throw new Error(qSetErr.message);
  if (!qSet) throw new Error("Reflection question set not found.");

  const zone = await resolveUserTimezone(admin, ctx.userId, args.tz ?? null);
  const log_date = args.log_date ?? todayIsoInZone(zone);

  const { data: existing } = await admin
    .from("progress_logs")
    .select("answer")
    .eq("user_id", ctx.userId)
    .eq("question_key", q.key)
    .eq("log_date", log_date)
    .maybeSingle();

  const tag = agentTagFor(ctx.agentKey);
  const chunk = formatTaggedChunk("voice", args.text, new Date(), tag);
  const merged = mergeFreeText(existing?.answer, chunk);

  const { error } = await ctx.client.from("progress_logs").upsert(
    [
      {
        user_id: ctx.userId,
        organisation_id: ctx.organisationId,
        question_set_id: qSet.id,
        question_set_key: qSet.key,
        question_set_version: qSet.version,
        question_definition_id: q.id,
        question_key: q.key,
        question_version: 1,
        question_prompt_snapshot: q.prompt,
        log_date,
        surface_key: "progress_page",
        section: typeof q.metadata?.section === "string" ? q.metadata.section : null,
        field: q.output_mapping?.field ?? null,
        response_type: q.response_type,
        answer: merged,
        source: "agent",
        metadata: {
          agent_key: ctx.agentKey ?? null,
          channel: ctx.surface ?? "in_app",
        },
      },
    ],
    { onConflict: "user_id,question_key,log_date" },
  );
  if (error) throw new Error(error.message);

  return { success: true, tag, log_date, length: merged.length };
}

/* ------------------- background analytics refresh kick ------------------- */
// Canonical implementation lives in `./analytics/kick.ts` (imported above).
// Both edge fns and the Node side share the same contract — do not redeclare.

/* ============================================================ schemas ===== */

const profilePatchSchema = z
  .object({
    first_name: z.string().max(120).nullable().optional(),
    phone_number: z.string().max(40).nullable().optional(),
    date_of_birth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    gender: z.enum(["female", "male", "non_binary", "prefer_not_to_say"]).nullable().optional(),
    height_cm: z.number().min(50).max(260).nullable().optional(),
    weight_kg: z.number().min(20).max(400).nullable().optional(),
    home_postcode: z.string().max(20).nullable().optional(),
    home_location: z.string().max(200).nullable().optional(),
    work_postcode: z.string().max(20).nullable().optional(),
    work_location: z.string().max(200).nullable().optional(),
    timezone: z.string().max(80).nullable().optional(),
    locale: z.string().max(20).nullable().optional(),
  })
  .strict();

const preferenceItemSchema = z.object({
  question_key: z.string().min(1).max(160),
  answer: z.unknown(),
  question_order: z.number().int().min(0).optional(),
  section: z.string().max(120).optional(),
  question_text: z.string().max(2000).optional(),
  response_type: z.string().max(40).optional(),
  output_field: z.string().max(120).nullable().optional(),
  output_target: z.string().max(80).nullable().optional(),
  category: z.string().max(120).nullable().optional(),
  routine_key: z.string().max(120).nullable().optional(),
});

const preferencesPayloadSchema = z.object({
  items: z.array(preferenceItemSchema).min(1).max(100),
  source: z.string().max(40).default("agent"),
});

const routineItemSchema = z.object({
  routine_key: z.string().min(1).max(120),
  agent_key: z.string().max(80).optional(),
  enabled: z.boolean().optional(),
  scheduled_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable()
    .optional(),
  channel: z.enum(["in_app", "sms", "whatsapp", "voice"]).optional(),
  // Canonical: context (general | custom | reflection). Mirrors
  // SUPPORT_CONTEXTS in src/features/support/supportContexts.ts.
  context: z.enum(["general", "custom", "reflection"]).optional(),
  // Optional user-written text for the chosen topic.
  custom_text: z.string().max(2000).nullable().optional(),
  // phone_number is NOT accepted here. user_profiles.phone_number is the
  // single source of truth for outbound channels — see `write_user_profile`.
});

const routinesPayloadSchema = z.object({
  items: z.array(routineItemSchema).min(1).max(50),
});

const progressReadSchema = z
  .object({
    days: z.number().int().min(1).max(365).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const progressEntrySchema = z.object({
  question_key: z.string().min(1),
  value: z.unknown(),
  // Optional free-form per-entry metadata. Capped key length so the LLM
  // can't blow up storage. Values are jsonb in `progress_logs.metadata`.
  // Carries optional hints (e.g. `label`, `minutes`) and AI enrichment
  // results written by `write_progress_logs` (`ai_estimate`).
  metadata: z.record(z.string().min(1).max(64), z.unknown()).optional(),
  // Optional incremental-log controls for entry-bag keys
  // (`prg_water_glasses`, `prg_meal_kcal`,
  // `prg_activity_kcal`, `prg_mood_status`).
  // Default "add" for entry-bag keys; ignored for all other keys.
  //   add    – append a new entry, total = sum(entries)
  //   set    – replace entries with a single one
  //   update – mutate a specific entry by entry_id
  //   delete – remove a specific entry by entry_id
  mode: z.enum(["add", "set", "update", "delete"]).optional(),
  entry_id: z.string().min(1).max(80).optional(),
  // ISO timestamp the entry occurred at (clamped server-side).
  at: z.string().min(1).max(40).optional(),
});

const progressWriteSchema = z.object({
  log_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  source: z.enum(["manual", "voice"]).default("voice"),
  entries: z.array(progressEntrySchema).min(1).max(200),
  tz: z.string().trim().min(1).max(80).optional(),
});

/**
 * AI enrichment for Aria's free-form progress entries.
 *
 * `write_progress_logs` keeps its original single-write-path behaviour
 * (everything lands in `progress_logs`). The enrichment step runs BEFORE
 * the insert for the three text-shaped wellbeing keys Aria may emit when
 * the user describes things instead of giving numbers. Estimates are
 * stored in the row's `metadata.ai_estimate` so the wellbeing reader
 * can sum glasses/kcal from Aria's rows alongside the wellbeing agent's.
 *
 * Modularity is at the AGENT level (Aria / Ellen / Dawn / …): every
 * agent writes to `progress_logs`; readers union by question_key.
 */
type ProgressEntry = z.infer<typeof progressEntrySchema>;

const AI_ENRICH_KEYS = new Set<string>([
  "prg_water_text",
  "prg_meal_text",
  "prg_activity_text",
]);

/* ----------------- progress entry normalisation (Aria) -----------------
 * Aria sometimes:
 *   - sends valid-sounding but wrong select values (e.g. prg_sleep_status="well")
 *   - dumps structured wake/mood statements into prg_reflection_summary
 *
 * We normalise BEFORE writing so the Progress page reflects what the user
 * actually said. Conservative: only act on clear patterns; keep reflection
 * text intact, just add the missing structured entry.
 * ------------------------------------------------------------------------ */

const WAKE_STATUS_VALUES = new Set([
  "great",
  "refreshed",
  "okay",
  "groggy",
  "rough",
  "rough_start",
]);
const SLEEP_STATUS_VALUES = new Set(["good", "okay", "bad"]);
const MOOD_STATUS_VALUES = new Set(["good", "okay", "bad"]);
const MOOD_TAG_VALUES = new Set([
  "great",
  "happy",
  "calm",
  "focused",
  "energised",
  "alright",
  "okay",
  "tired",
  "low",
  "anxious",
]);

const WAKE_WORD_MAP: Record<string, string> = {
  great: "great",
  amazing: "great",
  refreshed: "refreshed",
  rested: "refreshed",
  okay: "okay",
  ok: "okay",
  alright: "okay",
  fine: "okay",
  groggy: "groggy",
  sluggish: "groggy",
  tired: "groggy",
  rough: "rough",
  bad: "rough",
  awful: "rough",
  terrible: "rough",
  "rough start": "rough_start",
  rough_start: "rough_start",
};

const SLEEP_WORD_MAP: Record<string, string> = {
  good: "good",
  well: "good",
  great: "good",
  amazing: "good",
  fine: "okay",
  okay: "okay",
  ok: "okay",
  alright: "okay",
  decent: "okay",
  bad: "bad",
  badly: "bad",
  poorly: "bad",
  rough: "bad",
  terrible: "bad",
  awful: "bad",
};

const MOOD_STATUS_WORD_MAP: Record<string, string> = {
  good: "good",
  great: "good",
  amazing: "good",
  happy: "good",
  okay: "okay",
  ok: "okay",
  alright: "okay",
  fine: "okay",
  bad: "bad",
  low: "bad",
  awful: "bad",
  terrible: "bad",
};

const MOOD_TAG_SYNONYMS: Record<string, string> = {
  great: "great",
  happy: "happy",
  joyful: "happy",
  calm: "calm",
  peaceful: "calm",
  relaxed: "calm",
  focused: "focused",
  productive: "focused",
  sharp: "focused",
  energised: "energised",
  energized: "energised",
  energetic: "energised",
  alright: "alright",
  okay: "okay",
  ok: "okay",
  fine: "okay",
  tired: "tired",
  exhausted: "tired",
  drained: "tired",
  low: "low",
  sad: "low",
  down: "low",
  anxious: "anxious",
  worried: "anxious",
  stressed: "anxious",
};

function mapWord(map: Record<string, string>, raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.toLowerCase().trim().replace(/[.!?,]+$/g, "");
  if (!cleaned) return null;
  if (map[cleaned]) return map[cleaned];
  const collapsed = cleaned.replace(/[\s-]+/g, "_");
  if (map[collapsed]) return map[collapsed];
  return null;
}

function extractStructuredFromReflection(text: string): ProgressEntry[] {
  const out: ProgressEntry[] = [];
  if (!text) return out;
  const lower = text.toLowerCase();

  // Wake feeling: "woke up feeling X" / "woke up X" / "wake up was X"
  const wakeRe = /wo(?:ke|k(?:e)?)\s+up\s+(?:feeling\s+|feel\s+)?([a-z ]+?)(?:[.,;!?]|$|\s+(?:today|this morning))/i;
  const wakeMatch = lower.match(wakeRe);
  if (wakeMatch) {
    const phrase = wakeMatch[1].trim();
    // Try multi-word match first ("rough start"), then last word.
    const mapped =
      mapWord(WAKE_WORD_MAP, phrase) ||
      mapWord(WAKE_WORD_MAP, phrase.split(/\s+/).pop() ?? "");
    if (mapped) out.push({ question_key: "prg_wake_up_status", value: mapped });
  }

  // Sleep quality: "slept X" / "sleep was X" / "sleep last night was X"
  const sleepRe = /(?:slept|sleep\s+(?:was|last night was|quality was)?)\s+([a-z]+)/i;
  const sleepMatch = lower.match(sleepRe);
  if (sleepMatch) {
    const mapped = mapWord(SLEEP_WORD_MAP, sleepMatch[1]);
    if (mapped) out.push({ question_key: "prg_sleep_status", value: mapped });
  }

  // Mood tags: collect all known mood adjectives mentioned with "mood" or "feeling"
  if (/\bmood\b|\bfeeling\b|\bfeel\b/.test(lower)) {
    const tags = new Set<string>();
    for (const [word, canonical] of Object.entries(MOOD_TAG_SYNONYMS)) {
      const re = new RegExp(`\\b${word}\\b`, "i");
      if (re.test(lower) && MOOD_TAG_VALUES.has(canonical)) tags.add(canonical);
    }
    if (tags.size > 0) {
      out.push({ question_key: "prg_mood_tags", value: Array.from(tags) });
    }
  }

  return out;
}

function normalizeProgressEntries(entries: ProgressEntry[]): ProgressEntry[] {
  const result: ProgressEntry[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const key = entry.question_key;

    // 1. Fix invalid select values for status fields.
    if (key === "prg_wake_up_status") {
      const mapped = mapWord(WAKE_WORD_MAP, entry.value);
      if (mapped) {
        result.push({ ...entry, value: mapped });
        seenKeys.add(key);
        continue;
      }
      // Drop entries with no valid mapping rather than store garbage.
      if (typeof entry.value === "string" && !WAKE_STATUS_VALUES.has(entry.value)) {
        continue;
      }
    } else if (key === "prg_sleep_status") {
      const mapped = mapWord(SLEEP_WORD_MAP, entry.value);
      if (mapped) {
        result.push({ ...entry, value: mapped });
        seenKeys.add(key);
        continue;
      }
      if (typeof entry.value === "string" && !SLEEP_STATUS_VALUES.has(entry.value)) {
        continue;
      }
    } else if (key === "prg_mood_status") {
      const mapped = mapWord(MOOD_STATUS_WORD_MAP, entry.value);
      if (mapped) {
        result.push({ ...entry, value: mapped });
        seenKeys.add(key);
        continue;
      }
      if (typeof entry.value === "string" && !MOOD_STATUS_VALUES.has(entry.value)) {
        continue;
      }
    } else if (key === "prg_mood_tags" && Array.isArray(entry.value)) {
      const mapped = (entry.value as unknown[])
        .map((v) => mapWord(MOOD_TAG_SYNONYMS, v))
        .filter((v): v is string => !!v && MOOD_TAG_VALUES.has(v));
      const unique = Array.from(new Set(mapped));
      if (unique.length) {
        result.push({ ...entry, value: unique });
        seenKeys.add(key);
      }
      continue;
    }

    result.push(entry);
    seenKeys.add(key);
  }

  // 2. For reflection entries, also emit structured wake/mood/sleep entries
  //    when the text clearly contains them and the batch didn't already
  //    include them.
  for (const entry of entries) {
    if (entry.question_key !== "prg_reflection_summary") continue;
    const text = typeof entry.value === "string" ? entry.value : "";
    const extracted = extractStructuredFromReflection(text);
    for (const ex of extracted) {
      if (seenKeys.has(ex.question_key)) continue;
      result.push(ex);
      seenKeys.add(ex.question_key);
    }
  }

  return result;
}

async function enrichProgressEntry(
  ctx: ActionContext,
  entry: ProgressEntry,
): Promise<ProgressEntry> {
  if (!AI_ENRICH_KEYS.has(entry.question_key)) return entry;
  const text =
    typeof entry.value === "string" ? entry.value.trim() : "";
  if (!text) return entry;

  // Already enriched (e.g. retry/replay) — don't burn another call.
  const meta = entry.metadata ?? {};
  if (meta.ai_estimate && typeof meta.ai_estimate === "object") return entry;

  try {
    let estimate: Record<string, unknown> | null = null;
    if (entry.question_key === "prg_meal_text") {
      const r = await estimateMealKcal(text);
      if (r) estimate = { ...r };
    } else if (entry.question_key === "prg_activity_text") {
      let weightKg: number | null = null;
      try {
        const { data: profile } = await adminClient()
          .from("user_profiles")
          .select("weight_kg")
          .eq("user_id", ctx.userId)
          .maybeSingle();
        const w = (profile as any)?.weight_kg;
        if (typeof w === "number" && w > 0) weightKg = w;
      } catch {
        /* best-effort */
      }
      const r = await estimateActivityKcal(text, weightKg);
      if (r) estimate = { ...r };
    } else if (entry.question_key === "prg_water_text") {
      const r = await estimateWaterGlasses(text);
      if (r) estimate = { ...r };
    }
    if (!estimate) return entry;
    return { ...entry, metadata: { ...meta, ai_estimate: estimate } };
  } catch {
    return entry;
  }
}

const observationsSchema = z
  .object({
    days: z.number().int().min(1).max(90).optional(),
    analytics_key: z.string().max(120).optional(),
  })
  .strict();

const resultsSchema = z
  .object({
    result_type: z.string().max(80).optional(),
    days: z.number().int().min(1).max(90).optional(),
  })
  .strict();

const agentQuestionsReadSchema = z
  .object({
    source_question_set_key: z.string().min(1).max(120).optional(),
    time_window: z.enum(["morning", "afternoon", "evening"]).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const endAgentSessionSchema = z
  .object({
    session_id: z.string().uuid(),
    status: z.enum(["completed", "abandoned"]).default("completed"),
  })
  .strict();

const emptySchema = z.object({}).strict().optional().default({});

const analyticsInsightsSchema = z
  .object({
    source_domain: z
      .enum(["wellbeing", "wake_up", "meditation", "habit", "progress"])
      .optional(),
    limit: z.number().int().min(1).max(50).optional(),
  })
  .strict()
  .optional()
  .default({});

const appendReflectionSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
    log_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const wellbeingTodaySchema = z
  .object({
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .optional()
  .default({});

const wellbeingWindowSchema = z
  .object({
    tz: z.string().trim().min(1).max(80).optional(),
    days: z.number().int().min(1).max(120).optional(),
    /** Optional explicit window (ISO `YYYY-MM-DD`). When both are present
     *  they override `days` and the rolling-from-today default. */
    window_start: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    window_end: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict()
  .optional()
  .default({});

/* ----- entry-level logging schemas (food / activity / mood with `at`) ----- */

const atString = z.string().trim().min(1).max(40).optional();

const logFoodEntrySchema = z
  .object({
    kcal: z.number().finite().min(-50).max(5000).optional(),
    label: z.string().trim().max(120).optional(),
    at: atString,
    op: z.enum(["add", "update", "delete", "set"]).default("add").optional(),
    entry_id: z.string().trim().min(1).max(80).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const logActivityEntrySchema = z
  .object({
    kcal: z.number().finite().min(-50).max(5000).optional(),
    minutes: z.number().finite().min(0).max(1440).optional(),
    label: z.string().trim().max(120).optional(),
    at: atString,
    op: z.enum(["add", "update", "delete", "set"]).default("add").optional(),
    entry_id: z.string().trim().min(1).max(80).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const logMoodCheckinSchema = z
  .object({
    value: z.enum(["good", "okay", "bad"]),
    at: atString,
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

const logWaterEntrySchema = z
  .object({
    glasses: z.number().finite().min(-20).max(50).optional(),
    label: z.string().trim().max(120).optional(),
    at: atString,
    op: z.enum(["add", "update", "delete", "set"]).default("add").optional(),
    entry_id: z.string().trim().min(1).max(80).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

/**
 * Batched wellbeing writer. Ellen calls this once per user turn with every
 * wellbeing answer the user just gave. Each item is
 * `{ source_question_key, answer, op?, label?, at?, minutes? }`. The handler
 * routes by `source_question_key` to `writeWellbeingEntry` (water/food/
 * activity) or `writeMoodCheckin` (mood).
 */
const WELLBEING_SOURCE_KEYS = [
  "prg_water_glasses",
  "prg_meal_kcal",
  "prg_activity_kcal",
  "prg_mood_status",
] as const;

const wellbeingAnswerItemSchema = z
  .object({
    source_question_key: z.enum(WELLBEING_SOURCE_KEYS),
    answer: z.unknown(),
    op: z.enum(["add", "set"]).optional(),
    label: z.string().trim().max(120).optional(),
    at: atString,
    minutes: z.number().finite().min(0).max(1440).optional(),
  })
  .strict();

const writeWellbeingAnswersSchema = z
  .object({
    answers: z.array(wellbeingAnswerItemSchema).min(1).max(20),
    tz: z.string().trim().min(1).max(80).optional(),
    /**
     * Optional free-text reflection appended to today's
     * `prg_reflection_summary` in the same call. Tagged with the agent key
     * server-side. Lets each ElevenLabs turn ship metrics + journal in one
     * tool call instead of two.
     */
    reflection: z.string().trim().min(1).max(2000).optional(),
  })
  .strict();

/* ========================================================== allowlists ===== */

const READ_AGENTS = [
  "main_agent",
  "analytics_agent",
  "wake_up_agent",
  "meditation_agent",
  "support_agent",
  "wellbeing_agent",
  "habit_agent",
];

/* ============================================================ actions ===== */

export const ACTIONS: Record<string, ActionDefinition> = {
  read_user_profile: {
    inputSchema: emptySchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["main_agent", "support_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx) => {
      const { data, error } = await ctx.client
        .from("user_profiles")
        .select(
          "user_id, email, first_name, phone_number, date_of_birth, gender, height_cm, weight_kg, home_postcode, home_location, work_postcode, work_location, timezone, locale, onboarding_completed, onboarding_completed_at, created_at, updated_at",
        )
        .eq("user_id", ctx.userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return { profile: data };
    },
  },

  write_user_profile: {
    inputSchema: profilePatchSchema,
    allowedAgents: ["main_agent", "support_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      if (!input || Object.keys(input).length === 0) return { success: true, updated: 0 };
      if ("phone_number" in (input as Record<string, unknown>)) {
        (input as Record<string, unknown>).phone_number = sanitizePhone(
          (input as { phone_number?: string | null }).phone_number,
        );
      }
      const { error } = await ctx.client
        .from("user_profiles")
        .upsert({ user_id: ctx.userId, ...input }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      return { success: true, updated: Object.keys(input).length };
    },
  },

  read_user_preferences: {
    inputSchema: emptySchema as unknown as z.ZodType<unknown>,
    allowedAgents: READ_AGENTS,
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx) => {
      const { data, error } = await ctx.client
        .from("user_preferences")
        .select(
          "id, question_key, question_order, section, question_text, answer, response_type, output_field, output_target, category, routine_key, source, created_at, updated_at",
        )
        .eq("user_id", ctx.userId)
        .order("question_order", { ascending: true });
      if (error) throw new Error(error.message);
      return { preferences: data ?? [] };
    },
  },

  write_user_preferences: {
    inputSchema: preferencesPayloadSchema,
    // Every agent can persist preference keys it discovers (Aria for
    // cross-cutting prefs, Dawn for wake prefs, Habit/Wellbeing/Meditation/
    // Support for their own scoped `onb_*` keys). System prompts narrow
    // the keys each agent is allowed to touch. All keys live in the
    // `onb_*` onboarding namespace.
    allowedAgents: READ_AGENTS,
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof preferencesPayloadSchema>;
      const rows = data.items.map((item) => ({
        user_id: ctx.userId,
        organisation_id: ctx.organisationId,
        question_key: item.question_key,
        question_order: item.question_order ?? 0,
        section: item.section ?? "Agent",
        question_text: item.question_text ?? item.question_key,
        answer: item.answer ?? null,
        source: data.source,
        response_type: item.response_type ?? "text",
        output_field: item.output_field ?? null,
        output_target: item.output_target ?? "user_preferences",
        category: item.category ?? null,
        routine_key: item.routine_key ?? null,
      }));
      const { error } = await ctx.client
        .from("user_preferences")
        .upsert(rows, { onConflict: "user_id,question_key" });
      if (error) throw new Error(error.message);
      return { success: true, written: rows.length };
    },
  },

  // Canonical routine tools — all reads/writes go through actions.agent.ts
  // so the support module owns its tables. Writes are restricted to the
  // support_agent (other agents can read for context, never mutate).
  read_agent_routines: {
    inputSchema: emptySchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["main_agent", "support_agent", "habit_agent", "wake_up_agent", "wellbeing_agent", "meditation_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx) => {
      // Domain agents (non-main, non-support) only see their own routines.
      const scopeAgentKey =
        ctx.agentKey && ctx.agentKey !== "main_agent" && ctx.agentKey !== "support_agent"
          ? ctx.agentKey
          : null;
      const routines = await readSupportRoutines(ctx.client, ctx.userId, scopeAgentKey);
      return { routines };
    },
  },

  write_agent_routines: {
    inputSchema: routinesPayloadSchema,
    allowedAgents: ["main_agent", "support_agent", "habit_agent", "wake_up_agent", "wellbeing_agent", "meditation_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof routinesPayloadSchema>;
      const { written } = await writeSupportRoutines(
        {
          client: ctx.client,
          userId: ctx.userId,
          organisationId: ctx.organisationId,
          agentKey: ctx.agentKey,
        },
        data.items,
      );
      return { success: true, written };
    },
  },

  /**
   * LEGACY tool name — kept only for ElevenLabs voice-agent compatibility.
   * Backed by `agent_routines`. Prefer `read_agent_routines` for new agents.
   */
  read_user_routines: {
    inputSchema: emptySchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["main_agent", "support_agent", "habit_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx) => {
      const routines = await readSupportRoutines(ctx.client, ctx.userId);
      return { routines };
    },
  },

  /**
   * LEGACY tool name — kept only for ElevenLabs voice-agent compatibility.
   * Backed by `agent_routines`. Prefer `write_agent_routines` for new agents.
   */
  write_user_routines: {
    inputSchema: routinesPayloadSchema,
    allowedAgents: ["main_agent", "support_agent", "habit_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof routinesPayloadSchema>;
      const { written } = await writeSupportRoutines(
        {
          client: ctx.client,
          userId: ctx.userId,
          organisationId: ctx.organisationId,
          agentKey: ctx.agentKey,
        },
        data.items,
      );
      return { success: true, written };
    },
  },

  read_progress_logs: {
    inputSchema: progressReadSchema as unknown as z.ZodType<unknown>,
    allowedAgents: READ_AGENTS,
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof progressReadSchema>;
      const limit = data.limit ?? 100;
      let query = ctx.client
        .from("progress_logs")
        .select(
          "id, log_date, question_key, question_set_key, question_prompt_snapshot, response_type, answer, source, section, field, created_at, updated_at",
        )
        .eq("user_id", ctx.userId)
        .order("log_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (data.days) {
        const zone = await resolveUserTimezone(adminClient(), ctx.userId, data.tz);
        const today = todayIsoInZone(zone);
        const since = shiftIsoDate(today, -data.days);
        query = query.gte("log_date", since);
      }
      const { data: rows, error } = await query;
      if (error) throw new Error(error.message);
      return { logs: rows ?? [] };
    },
  },

  write_progress_logs: {
    // Aria's single write path. Every entry lands in `progress_logs`.
    // Specialist agents (Ellen / Dawn / …) write via their own tools to
    // their own keys; the wellbeing read unions both sources by key.
    //
    // For Aria's free-form wellbeing keys (`prg_water_text`,
    // `prg_meal_text`, `prg_activity_text`) an AI estimator runs before
    // insert and stores `{ kcal, glasses, minutes, confidence, … }` into
    // the row's `metadata.ai_estimate`. The wellbeing reader pulls those
    // numbers when summing Home rings — no second write, no new tool.
    inputSchema: progressWriteSchema,
    // `support_agent` is allowed because in the "general" support context
    // it walks the user through `missing_progress_today` (same dual-shape
    // numeric/`*_text` contract as Aria). Branching to skip writes in the
    // "custom" / "reflection" contexts is enforced softly via the prompt.
    allowedAgents: [
      "main_agent",
      "wake_up_agent",
      "meditation_agent",
      "support_agent",
      "wellbeing_agent",
      "habit_agent",
    ],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof progressWriteSchema>;
      const admin = adminClient();

      // Route entry-bag wellbeing keys through the shared per-entry
      // writer so any agent can log water / food / activity / mood
      // through the canonical `write_progress_logs` tool — no bespoke
      // tools required. Other keys fall through to the standard
      // question-set upsert below.
      const ENTRY_BAG_KEYS = new Set([
        "prg_water_glasses",
        "prg_meal_kcal",
        "prg_activity_kcal",
      ]);
      const entryBagEntries = data.entries.filter((e) =>
        ENTRY_BAG_KEYS.has(e.question_key) || e.question_key === "prg_mood_status",
      );
      const passthroughEntries = data.entries.filter(
        (e) => !ENTRY_BAG_KEYS.has(e.question_key) && e.question_key !== "prg_mood_status",
      );
      let routedCount = 0;
      let entryBagSkipped = 0;
      let entryBagFirstError: string | null = null;
      for (const entry of entryBagEntries) {
        try {
          if (entry.question_key === "prg_mood_status") {
            const v = entry.value;
            if (v === "good" || v === "okay" || v === "bad") {
              await writeMoodCheckin(ctx, { value: v, at: entry.at, tz: data.tz });
              routedCount++;
            } else {
              entryBagSkipped++;
            }
            continue;
          }
          const amount = typeof entry.value === "number" ? entry.value : Number(entry.value);
          if (!Number.isFinite(amount)) {
            entryBagSkipped++;
            if (!entryBagFirstError) {
              entryBagFirstError = `${entry.question_key}: non-numeric value`;
            }
            continue;
          }
          const meta = (entry.metadata ?? {}) as Record<string, unknown>;
          await writeWellbeingEntry(ctx, {
            questionKey: entry.question_key as
              | "prg_water_glasses"
              | "prg_meal_kcal"
              | "prg_activity_kcal",
            op: entry.mode ?? "add",
            entryId: entry.entry_id ?? null,
            amount,
            label: typeof meta.label === "string" ? meta.label : null,
            meta: meta,
            at: entry.at ?? null,
            tz: data.tz ?? null,
          });
          routedCount++;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(
            "[write_progress_logs] entry-bag route failed",
            { question_key: entry.question_key, message },
          );
          entryBagSkipped++;
          if (!entryBagFirstError) entryBagFirstError = `${entry.question_key}: ${message}`;
        }
      }

      // If every incoming entry was an entry-bag key, return early.
      if (passthroughEntries.length === 0) {
        // Whole batch was entry-bag and every one failed → surface the error
        // so ElevenLabs / agent_tool_calls.error_message reflect reality
        // instead of a fake `success:true, written:0`.
        if (routedCount === 0 && entryBagSkipped > 0) {
          throw new Error(
            entryBagFirstError ?? "write_progress_logs: all entry-bag writes failed",
          );
        }
        kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
        return {
          success: true,
          written: routedCount,
          skipped: entryBagSkipped,
          ai_enriched: 0,
          ...(entryBagFirstError ? { first_error: entryBagFirstError } : {}),
        };
      }

      // Normalise BEFORE enrichment: fix invalid select values and
      // extract structured wake/mood/sleep entries from reflection text.
      const normalisedEntries = normalizeProgressEntries(passthroughEntries);

      // Enrich Aria's free-form wellbeing entries with AI-estimated
      // numbers (best-effort; failure just stores the raw text).
      const enrichedEntries = await Promise.all(
        normalisedEntries.map((entry) => enrichProgressEntry(ctx, entry)),
      );
      const aiEnrichedCount = enrichedEntries.filter(
        (e) => e.metadata?.ai_estimate,
      ).length;

      const { data: qSet, error: qSetErr } = await admin
        .from("question_sets")
        .select("id, key, version")
        .eq("organisation_id", ctx.organisationId)
        .eq("surface_key", "progress_page")
        .eq("status", "active")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (qSetErr) throw new Error(qSetErr.message);
      if (!qSet) throw new Error("Progress feature is not enabled for this organisation.");

      const { data: items, error: itemsErr } = await admin
        .from("question_set_items")
        .select("question_id")
        .eq("question_set_id", qSet.id)
        .eq("status", "active");
      if (itemsErr) throw new Error(itemsErr.message);

      const questionIds = (items ?? []).map((i: any) => i.question_id);
      const { data: defs, error: defsErr } = await admin
        .from("question_definitions")
        .select("id, key, prompt, response_type, output_mapping, metadata")
        .in("id", questionIds.length ? questionIds : ["00000000-0000-0000-0000-000000000000"]);
      if (defsErr) throw new Error(defsErr.message);

      const byKey = new Map<string, any>((defs ?? []).map((d: any) => [d.key, d]));
      const zone = await resolveUserTimezone(admin, ctx.userId, data.tz);
      const log_date = data.log_date ?? todayIsoInZone(zone);

      // Free-text answers are appended (with [aria HH:MM] / [manual HH:MM]
      // prefix) so neither voice nor manual edits clobber the other.
      const freeTextKeys: string[] = [];
      for (const entry of enrichedEntries) {
        const q = byKey.get(entry.question_key);
        if (q && isFreeText(q.response_type)) freeTextKeys.push(q.key);
      }
      const existingByKey = new Map<string, unknown>();
      if (freeTextKeys.length) {
        const { data: existing } = await admin
          .from("progress_logs")
          .select("question_key, answer")
          .eq("user_id", ctx.userId)
          .eq("log_date", log_date)
          .in("question_key", freeTextKeys);
        for (const row of (existing ?? []) as any[]) {
          existingByKey.set(row.question_key, row.answer);
        }
      }

      const now = new Date();
      const rows = enrichedEntries.flatMap((entry) => {
        const q = byKey.get(entry.question_key);
        if (!q) return [];

        let answer: unknown;
        if (isFreeText(q.response_type)) {
          const incoming = coerceToText(entry.value);
          if (!incoming.trim()) return [];
          const chunk = formatTaggedChunk(data.source, incoming, now);
          answer = mergeFreeText(existingByKey.get(q.key), chunk);
        } else {
          answer = entry.value ?? null;
        }

        return [
          {
            user_id: ctx.userId,
            organisation_id: ctx.organisationId,
            question_set_id: qSet.id,
            question_set_key: qSet.key,
            question_set_version: qSet.version,
            question_definition_id: q.id,
            question_key: q.key,
            question_version: 1,
            question_prompt_snapshot: q.prompt,
            log_date,
            surface_key: "progress_page",
            section: typeof q.metadata?.section === "string" ? q.metadata.section : null,
            field: q.output_mapping?.field ?? null,
            response_type: q.response_type,
            answer,
            source: data.source === "manual" ? "manual" : "agent",
            metadata: {
              ...(entry.metadata ?? {}),
              ...(data.source === "voice"
                ? { channel: "voice", agent_key: ctx.agentKey ?? null }
                : {}),
            },
          },
        ];
      });

      if (!rows.length) {
        return {
          success: true,
          written: 0,
          skipped: enrichedEntries.length,
          ai_enriched: aiEnrichedCount,
        };
      }

      const { error } = await ctx.client
        .from("progress_logs")
        .upsert(rows, { onConflict: "user_id,question_key,log_date" });
      if (error) throw new Error(error.message);

      // Mirror Aria's wellbeing answers into the `*_logged` rows the
      // Hydration / Nutrition / Activity / Mood cards read on /progress.
      // Best-effort: failure here MUST NOT fail the primary write.
      try {
        await mirrorAriaToWellbeing(
          ctx,
          enrichedEntries as Array<{
            question_key: string;
            value: unknown;
            metadata?: Record<string, unknown>;
          }>,
          log_date,
        );
      } catch (err) {
        console.error("[aria-bridge] mirrorAriaToWellbeing failed:", err);
      }

      // Background analytics refresh (esp. for Aria's voice writes — the
      // TanStack server-fn path also triggers analytics inline, so this
      // keeps the two paths in sync).
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);

      return {
        success: true,
        written: rows.length + routedCount,
        skipped: enrichedEntries.length - rows.length,
        ai_enriched: aiEnrichedCount,
      };
    },
  },

  read_analytics_insights: {
    // Single insights reader for every agent. Each pillar agent passes its
    // own `source_domain` (e.g. wake_up_agent → "wake_up"); Archie omits it
    // for the cross-pillar view. Server-side enforces the domain filter, so
    // there is no need for per-pillar wrapper tools.
    inputSchema: analyticsInsightsSchema as unknown as z.ZodType<unknown>,
    allowedAgents: [
      "main_agent",
      "analytics_agent",
      "wake_up_agent",
      "wellbeing_agent",
      "meditation_agent",
      "habit_agent",
    ],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof analyticsInsightsSchema>;
      let q = ctx.client
        .from("analytics_insights")
        .select(
          "id, insight_type, title, summary, body, severity, priority_score, status, day_part, source_domain, window_start, window_end, created_at",
        )
        .eq("user_id", ctx.userId)
        .eq("status", "active")
        .is("dismissed_at", null)
        .order("priority_score", { ascending: false, nullsFirst: false })
        .limit(data.limit ?? 20);
      if (data.source_domain) q = q.eq("source_domain", data.source_domain);
      const { data: rows, error } = await q;
      if (error) throw new Error(error.message);
      return { insights: rows ?? [] };
    },
  },

  read_analytics_observations: {
    inputSchema: observationsSchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["main_agent", "analytics_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof observationsSchema>;
      const days = data.days ?? 14;
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - days);
      let query = ctx.client
        .from("analytics_observations")
        .select(
          "id, log_date, day_part, analytics_key, analytics_label, canonical_key, signal_type, value_type, numeric_value, normalized_value, boolean_value, category_value, tag_values, text_value, classification_key, classification_label, classification_rank, observed_at, evidence_json",
        )
        .eq("user_id", ctx.userId)
        .eq("status", "active")
        .gte("log_date", since.toISOString().slice(0, 10))
        .order("observed_at", { ascending: false })
        .limit(200);
      if (data.analytics_key) query = query.eq("analytics_key", data.analytics_key);
      const { data: rows, error } = await query;
      if (error) throw new Error(error.message);
      return { observations: rows ?? [] };
    },
  },

  read_analytics_results: {
    inputSchema: resultsSchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["main_agent", "analytics_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof resultsSchema>;
      const days = data.days ?? 30;
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - days);
      let query = ctx.client
        .from("analytics_results")
        .select(
          "id, result_type, result_key, result_label, analytics_key, canonical_key, signal_type, related_analytics_key, related_canonical_key, related_signal_type, window_type, window_start, window_end, day_part, value_numeric, value_text, classification_key, classification_label, classification_rank, sample_count, strength, confidence, direction, severity, computed_at",
        )
        .eq("user_id", ctx.userId)
        .eq("status", "active")
        .gte("window_start", since.toISOString().slice(0, 10))
        .order("computed_at", { ascending: false })
        .limit(100);
      if (data.result_type) query = query.eq("result_type", data.result_type);
      const { data: rows, error } = await query;
      if (error) throw new Error(error.message);
      return { results: rows ?? [] };
    },
  },

  /**
   * read_wellbeing_observations — same shape as read_analytics_observations
   * but scoped to source_domain='wellbeing'.
   */
  read_wellbeing_observations: {
    inputSchema: observationsSchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["wellbeing_agent", "main_agent", "analytics_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof observationsSchema>;
      const days = data.days ?? 14;
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - days);
      let query = ctx.client
        .from("analytics_observations")
        .select(
          "id, log_date, day_part, analytics_key, analytics_label, canonical_key, signal_type, value_type, numeric_value, normalized_value, boolean_value, category_value, tag_values, text_value, classification_key, classification_label, classification_rank, observed_at, evidence_json",
        )
        .eq("user_id", ctx.userId)
        .eq("status", "active")
        .eq("source_domain", "wellbeing")
        .gte("log_date", since.toISOString().slice(0, 10))
        .order("observed_at", { ascending: false })
        .limit(200);
      if (data.analytics_key) query = query.eq("analytics_key", data.analytics_key);
      const { data: rows, error } = await query;
      if (error) throw new Error(error.message);
      return { observations: rows ?? [] };
    },
  },

  /* ---------------- mapping-driven support tooling ---------------- */

  /**
   * Returns the agent-owned questions for the current time-window set
   * plus the always-asked tail set (on-track / mood / reflection).
   *
   * Resolution order for the time-window set:
   *  1. explicit `source_question_set_key`
   *  2. explicit `time_window` → `support_${window}_v1`
   *  3. user's local hour (resolved via user_profiles.timezone or `tz` hint)
   *
   * Answers are written via `write_progress_logs` like every other agent —
   * there is no separate mapping bridge.
   */
  read_agent_questions: {
    inputSchema: agentQuestionsReadSchema,
    allowedAgents: [
      "support_agent",
      "wellbeing_agent",
      "meditation_agent",
      "wake_up_agent",
      "habit_agent",
    ],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof agentQuestionsReadSchema>;
      const admin = adminClient();

      // Resolve which time-window set to load.
      let setKey = data.source_question_set_key ?? null;
      let resolvedWindow: "morning" | "afternoon" | "evening" | null = null;
      let resolvedTz: string | null = null;
      if (!setKey) {
        if (data.time_window) {
          resolvedWindow = data.time_window;
          setKey = setKeyForWindow(data.time_window);
        } else {
          resolvedTz = await resolveUserTimezone(admin, ctx.userId, data.tz);
          const hour = localHourInZone(resolvedTz);
          resolvedWindow = pickTimeWindow(hour);
          setKey = setKeyForWindow(resolvedWindow);
        }
      }

      const main = await readAgentOwnedQuestions(
        admin,
        ctx.organisationId,
        "support_agent",
        setKey,
      );

      const tail = await readAgentOwnedQuestions(
        admin,
        ctx.organisationId,
        "support_agent",
        SUPPORT_TAIL_SET_KEY,
      );

      return {
        set: main.set,
        questions: main.questions,
        tail: { set: tail.set, questions: tail.questions },
        resolved: {
          time_window: resolvedWindow,
          timezone: resolvedTz,
        },
      };
    },
  },

  end_agent_session: {
    inputSchema: endAgentSessionSchema,
    allowedAgents: [
      "support_agent",
      "wellbeing_agent",
      "meditation_agent",
      "wake_up_agent",
      "habit_agent",
    ],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof endAgentSessionSchema>;
      const admin = adminClient();
      const { error } = await admin
        .from("agent_sessions")
        .update({ status: data.status, ended_at: new Date().toISOString() } as never)
        .eq("id", data.session_id)
        .eq("user_id", ctx.userId)
        .eq("organisation_id", ctx.organisationId);
      if (error) throw new Error(error.message);
      return { success: true };
    },
  },

  /**
   * Wellbeing agent: returns today's BMR / TDEE / hydration / activity /
   * mood + a 0–100 wellness score, computed from user_profiles + today's
   * `wellbeing_daily` progress_logs.
   *
   * Result is cached into `agent_daily_metrics` (one row per user/day).
   * Formulas live in `src/features/wellbeing/metrics.ts` and are mirrored
   * inline here so the edge function has no cross-runtime imports — same
   * pattern as `local-date.ts`.
   */
  read_wellbeing_today: {
    inputSchema: wellbeingTodaySchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["wellbeing_agent", "main_agent", "analytics_agent", "support_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof wellbeingTodaySchema>;
      const admin = adminClient();
      const tz = await resolveUserTimezone(admin, ctx.userId, data.tz);
      const log_date = todayIsoInZone(tz);

      const [{ data: profile }, { data: actPref }, { data: nutPref }, { data: wellbeingLogs }, { data: ariaLogs }] = await Promise.all([
        ctx.client
          .from("user_profiles")
          .select("height_cm, weight_kg, date_of_birth, gender")
          .eq("user_id", ctx.userId)
          .maybeSingle(),
        ctx.client
          .from("user_preferences")
          .select("answer")
          .eq("user_id", ctx.userId)
          .eq("question_key", "onb_activity_level")
          .maybeSingle(),
        ctx.client
          .from("user_preferences")
          .select("answer")
          .eq("user_id", ctx.userId)
          .eq("question_key", "onb_nutrition_goal")
          .maybeSingle(),
        // Source 1 — Ellen's wellbeing-domain rows (existing behaviour).
        ctx.client
          .from("progress_logs")
          .select("question_key, answer, metadata")
          .eq("user_id", ctx.userId)
          .eq("question_set_key", "wellbeing_daily")
          .eq("log_date", log_date),
        // Source 2 — Aria's progress_daily_v1 rows for today's wellbeing
        // intent keys (numeric or _text with ai_estimate).
        ctx.client
          .from("progress_logs")
          .select("question_key, answer, metadata")
          .eq("user_id", ctx.userId)
          .eq("log_date", log_date)
          .eq("question_set_key", "progress_daily_v1")
          .in("question_key", [
            "prg_water_glasses",
            "prg_water_text",
            "prg_meals_count",
            "prg_meal_text",
            "prg_movement_minutes",
            "prg_activity_text",
            "prg_mood_status",
          ]),
      ]);

      // Aggregate today's logs (numbers sum, mood = last).
      let glasses = 0,
        food_kcal = 0,
        activity_kcal = 0;
      let mood: "good" | "okay" | "bad" | null = null;

      // Ellen's wellbeing-domain rows.
      for (const row of (wellbeingLogs ?? []) as Array<{
        question_key: string;
        answer: unknown;
      }>) {
        const v = row.answer as unknown;
        const num = typeof v === "number" ? v : Number(v);
        if (row.question_key === "prg_water_glasses" && Number.isFinite(num)) glasses += num;
        if (row.question_key === "prg_meal_kcal" && Number.isFinite(num)) food_kcal += num;
        if (row.question_key === "prg_activity_kcal" && Number.isFinite(num))
          activity_kcal += num;
        if (row.question_key === "prg_mood_status" && (v === "good" || v === "okay" || v === "bad")) {
          mood = v;
        }
      }

      // Aria's progress rows. Numeric keys read straight from `answer`;
      // `_text` keys pull from `metadata.ai_estimate`.
      for (const row of (ariaLogs ?? []) as Array<{
        question_key: string;
        answer: unknown;
        metadata: Record<string, unknown> | null;
      }>) {
        const k = row.question_key;
        const ans = row.answer;
        const num = typeof ans === "number" ? ans : Number(ans);
        const ai = (row.metadata?.ai_estimate ?? null) as
          | { glasses?: number; kcal?: number; minutes?: number }
          | null;

        if (k === "prg_water_glasses" && Number.isFinite(num)) glasses += num;
        else if (k === "prg_water_text" && ai && Number.isFinite(Number(ai.glasses)))
          glasses += Number(ai.glasses);

        if (k === "prg_meal_text" && ai && Number.isFinite(Number(ai.kcal)))
          food_kcal += Number(ai.kcal);
        // Aria's `prg_meals_count` is a meal count, not kcal — intentionally
        // not folded into the kcal ring (no fake data).

        if (k === "prg_activity_text" && ai && Number.isFinite(Number(ai.kcal)))
          activity_kcal += Number(ai.kcal);
        // `prg_movement_minutes` is minutes, not kcal — same reasoning.

        if (k === "prg_mood_status" && (ans === "good" || ans === "okay" || ans === "bad")) {
          mood = ans as "good" | "okay" | "bad";
        }
      }

      const metrics = computeWellbeing({
        height_cm: (profile?.height_cm as number | null) ?? null,
        weight_kg: (profile?.weight_kg as number | null) ?? null,
        date_of_birth: (profile?.date_of_birth as string | null) ?? null,
        gender: (profile?.gender as string | null) ?? null,
        activity_level: ((): "sedentary" | "light" | "moderate" | "active" | null => {
          const raw = actPref?.answer as unknown;
          const v =
            typeof raw === "string"
              ? raw
              : raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)
                ? String((raw as Record<string, unknown>).value)
                : null;
          return v === "sedentary" || v === "light" || v === "moderate" || v === "active"
            ? v
            : null;
        })(),
        glasses_today: glasses,
        food_kcal_today: food_kcal,
        activity_kcal_today: activity_kcal,
        mood_today: mood,
        nutrition_goal: ((): "lose" | "maintain" | "gain" | null => {
          const raw = nutPref?.answer as unknown;
          const v =
            typeof raw === "string"
              ? raw
              : raw && typeof raw === "object" && "value" in (raw as Record<string, unknown>)
                ? String((raw as Record<string, unknown>).value)
                : null;
          return v === "lose" || v === "maintain" || v === "gain" ? v : null;
        })(),
      });

      // Cache (best-effort; ignore failure so reads always succeed).
      await admin.from("agent_daily_metrics").upsert(
        {
          organisation_id: ctx.organisationId,
          user_id: ctx.userId,
          agent_key: "wellbeing_agent",
          log_date,
          metrics: metrics as unknown as Record<string, unknown>,
          formula_version: metrics.formula_version,
          computed_at: new Date().toISOString(),
        } as never,
        { onConflict: "organisation_id,user_id,agent_key,log_date" },
      );

      return {
        log_date,
        timezone: tz,
        profile_complete: Boolean(
          profile?.height_cm && profile?.weight_kg && profile?.date_of_birth,
        ),
        ...metrics,
      };
    },
  },

  /**
   * read_wellbeing_window — rolling-window aggregate of cached daily Wellbeing
   * metrics. Reads `agent_daily_metrics` rows produced by `read_wellbeing_today`
   * and averages `metrics.wellnessScore` + each `metrics.breakdown.*` over the
   * window. Days without a cached row are skipped (don't pollute the average).
   * Rows whose `formula_version` doesn't match the current FORMULA_VERSION are
   * also skipped, so a future formula change invalidates cleanly.
   *
   * This is the "Analytics" wellness score — same formula as Home, just
   * averaged across the window the user is viewing.
   */
  read_wellbeing_window: {
    inputSchema: wellbeingWindowSchema as unknown as z.ZodType<unknown>,
    allowedAgents: ["wellbeing_agent", "main_agent", "analytics_agent"],
    allowedSurfaces: "*",
    auditLevel: "errors_only",
    handler: async (ctx, input) => {
      const data = (input ?? {}) as z.infer<typeof wellbeingWindowSchema>;
      const admin = adminClient();
      const tz = await resolveUserTimezone(admin, ctx.userId, data.tz);
      const today = todayIsoInZone(tz);
      // Resolve the [windowStart, windowEnd] range. Explicit `window_start`
      // + `window_end` win (they let the /analytics page anchor to a
      // specific Mon→Sun week); otherwise fall back to a rolling `days`
      // window ending today. `window_end` is clamped to today (no future).
      const days = data.days ?? 30;
      let windowEnd = data.window_end ?? today;
      if (windowEnd > today) windowEnd = today;
      const windowStart = data.window_start ?? shiftIsoDate(windowEnd, -(days - 1));

      const { data: rows } = await ctx.client
        .from("agent_daily_metrics")
        .select("log_date, metrics, formula_version")
        .eq("user_id", ctx.userId)
        .eq("agent_key", "wellbeing_agent")
        .gte("log_date", windowStart)
        .lte("log_date", windowEnd)
        .order("log_date", { ascending: true });

      type Row = { log_date: string; metrics: Record<string, unknown>; formula_version: string };
      const valid = ((rows ?? []) as Row[]).filter((r) => r.formula_version === FORMULA_VERSION);

      const series = valid.map((r) => {
        const m = r.metrics ?? {};
        const score = typeof m.wellnessScore === "number" ? m.wellnessScore : null;
        const b = (m.breakdown as Record<string, unknown> | undefined) ?? {};
        const t = (m.today as Record<string, unknown> | undefined) ?? {};
        const p = (m.profile as Record<string, unknown> | undefined) ?? {};
        const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
        return {
          log_date: r.log_date,
          wellnessScore: score,
          breakdown: {
            hydration: typeof b.hydration === "number" ? b.hydration : null,
            calories: typeof b.calories === "number" ? b.calories : null,
            activity: typeof b.activity === "number" ? b.activity : null,
            mood: typeof b.mood === "number" ? b.mood : null,
          },
          totals: {
            glasses: numOrNull(t.waterLoggedGlasses),
            foodKcal: numOrNull(t.foodLoggedKcal),
            activityKcal: numOrNull(t.activityLoggedKcal),
          },
          targets: {
            glasses: numOrNull(p.waterTargetGlasses),
            foodKcal: numOrNull(p.calorieTargetKcal),
            activityKcal: numOrNull(p.activityTargetKcal),
          },
          nutrition_goal: (() => {
            const v = p.nutritionGoal;
            return v === "lose" || v === "maintain" || v === "gain" ? v : null;
          })(),
        };
      });

      function avg(nums: Array<number | null>): number | null {
        const xs = nums.filter((n): n is number => typeof n === "number");
        if (xs.length === 0) return null;
        return Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
      }

      function avgOneDecimal(nums: Array<number | null>): number | null {
        const xs = nums.filter((n): n is number => typeof n === "number");
        if (xs.length === 0) return null;
        return Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;
      }

      function latestTarget(field: "glasses" | "foodKcal" | "activityKcal"): number | null {
        for (let i = series.length - 1; i >= 0; i--) {
          const v = series[i].targets[field];
          if (typeof v === "number") return v;
        }
        return null;
      }

      function hitDays(field: "glasses" | "foodKcal" | "activityKcal"): number {
        let hit = 0;
        for (const s of series) {
          const v = s.totals[field];
          const t = s.targets[field];
          if (typeof v !== "number" || typeof t !== "number" || t <= 0) continue;
          // Hydration/activity = "at or above target". Calories = "within
          // ±15% of target" because both over- and under-eating count as off.
          if (field === "foodKcal") {
            if (Math.abs(v - t) / t <= 0.15) hit++;
          } else if (v >= t * 0.95) {
            hit++;
          }
        }
        return hit;
      }

      const totalLoggedDays = series.filter(
        (s) =>
          typeof s.totals.glasses === "number" ||
          typeof s.totals.foodKcal === "number" ||
          typeof s.totals.activityKcal === "number",
      ).length;

      return {
        log_date: windowEnd,
        timezone: tz,
        window_days: (() => {
          // Span of [windowStart, windowEnd] inclusive — falls back to
          // `days` so existing callers keep the same shape.
          const a = Date.UTC(
            ...(windowStart.split("-").map(Number) as [number, number, number]),
          );
          const b = Date.UTC(
            ...(windowEnd.split("-").map(Number) as [number, number, number]),
          );
          return Math.max(1, Math.round((b - a) / 86400000) + 1);
        })(),
        days_logged: series.length,
        composite: avg(series.map((s) => s.wellnessScore)),
        breakdown: {
          hydration: avg(series.map((s) => s.breakdown.hydration)),
          calories: avg(series.map((s) => s.breakdown.calories)),
          activity: avg(series.map((s) => s.breakdown.activity)),
          mood: avg(series.map((s) => s.breakdown.mood)),
        },
        averages: {
          glasses: avgOneDecimal(series.map((s) => s.totals.glasses)),
          foodKcal: avg(series.map((s) => s.totals.foodKcal)),
          activityKcal: avg(series.map((s) => s.totals.activityKcal)),
        },
        targets: {
          glasses: latestTarget("glasses"),
          foodKcal: latestTarget("foodKcal"),
          activityKcal: latestTarget("activityKcal"),
        },
        nutrition_goal: (() => {
          for (let i = series.length - 1; i >= 0; i--) {
            const v = series[i].nutrition_goal;
            if (v) return v;
          }
          return "maintain";
        })(),
        hit_target_days: {
          glasses: hitDays("glasses"),
          foodKcal: hitDays("foodKcal"),
          activityKcal: hitDays("activityKcal"),
          // Denominator for any of the three — same value, included for
          // client convenience so it doesn't have to recount.
          total_logged_days: totalLoggedDays,
        },
        series,
      };
    },
  },

  /**
   * Per-meal food entry. Lets the agent log a single meal at the
   * user-stated time (e.g. "I had pasta for breakfast"). Routes to the
   * correct local day automatically.
   */
  log_food_entry: {
    inputSchema: logFoodEntrySchema,
    allowedAgents: ["wellbeing_agent", "main_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof logFoodEntrySchema>;
      const out = await writeWellbeingEntry(ctx, {
        questionKey: "prg_meal_kcal",
        op: data.op ?? "add",
        entryId: data.entry_id ?? null,
        amount: data.kcal ?? null,
        label: data.label ?? null,
        meta: null,
        at: data.at ?? null,
        tz: data.tz ?? null,
      });
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      return out;
    },
  },

  /**
   * Per-bout activity entry (run, walk, gym session …). Same time-routing
   * semantics as `log_food_entry`.
   */
  log_activity_entry: {
    inputSchema: logActivityEntrySchema,
    allowedAgents: ["wellbeing_agent", "main_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof logActivityEntrySchema>;
      const meta: Record<string, unknown> | null =
        data.minutes != null ? { minutes: data.minutes } : null;
      const out = await writeWellbeingEntry(ctx, {
        questionKey: "prg_activity_kcal",
        op: data.op ?? "add",
        entryId: data.entry_id ?? null,
        amount: data.kcal ?? null,
        label: data.label ?? null,
        meta,
        at: data.at ?? null,
        tz: data.tz ?? null,
      });
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      return out;
    },
  },

  /**
   * Mood check-in at a stated time (e.g. "I felt great after lunch").
   * Aggregates across check-ins for the resolved local day.
   */
  log_mood_checkin: {
    inputSchema: logMoodCheckinSchema,
    allowedAgents: ["wellbeing_agent", "main_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof logMoodCheckinSchema>;
      const out = await writeMoodCheckin(ctx, {
        value: data.value,
        at: data.at ?? null,
        tz: data.tz ?? null,
      });
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      return out;
    },
  },

  /**
   * Per-glass hydration entry. Lets the agent log water at the user-stated
   * time (e.g. "I had a glass with breakfast"). Defaults to +1 glass when
   * `glasses` is omitted. Same time-routing semantics as `log_food_entry`.
   */
  log_water_entry: {
    inputSchema: logWaterEntrySchema,
    allowedAgents: ["wellbeing_agent", "main_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof logWaterEntrySchema>;
      const op = data.op ?? "add";
      const amount = data.glasses ?? (op === "add" ? 1 : null);
      const out = await writeWellbeingEntry(ctx, {
        questionKey: "prg_water_glasses",
        op,
        entryId: data.entry_id ?? null,
        amount,
        label: data.label ?? null,
        meta: null,
        at: data.at ?? null,
        tz: data.tz ?? null,
      });
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      return out;
    },
  },

  /**
   * Wellbeing-only batch writer. Ellen calls this once per user turn with
   * every metric the user just stated (water/food/activity/mood). Each item
   * is dispatched to the matching per-entry writer so tally semantics and
   * `metadata.entries[]` (tappable rows on Progress) stay intact. `op` is
   * per-item: default `add` (append), `set` only when the user states a
   * running total ("6 glasses total today", "actually it's…").
   */
  write_wellbeing_answers: {
    inputSchema: writeWellbeingAnswersSchema,
    allowedAgents: ["wellbeing_agent"],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof writeWellbeingAnswersSchema>;
      const results: Array<{
        source_question_key: (typeof WELLBEING_SOURCE_KEYS)[number];
        ok: boolean;
        error?: string;
        total?: number;
        previous?: number;
        log_date?: string;
        entry_id?: string | null;
        value?: "good" | "okay" | "bad";
        count?: number;
      }> = [];

      let anyWritten = false;
      for (const item of data.answers) {
        const key = item.source_question_key;
        try {
          if (key === "prg_mood_status") {
            const raw = item.answer;
            const moodValue =
              typeof raw === "string" && (raw === "good" || raw === "okay" || raw === "bad")
                ? (raw as "good" | "okay" | "bad")
                : null;
            if (!moodValue) throw new Error(`mood_today answer must be "good" | "okay" | "bad"`);
            const out = await writeMoodCheckin(ctx, {
              value: moodValue,
              at: item.at ?? null,
              tz: data.tz ?? null,
            });
            anyWritten = true;
            results.push({
              source_question_key: key,
              ok: true,
              log_date: out.log_date,
              value: out.value,
              count: out.count,
            });
            continue;
          }

          const questionKey = key as
            | "prg_water_glasses"
            | "prg_meal_kcal"
            | "prg_activity_kcal";
          const op = item.op ?? "add";
          const rawAnswer = item.answer;
          const parsed =
            typeof rawAnswer === "number"
              ? rawAnswer
              : typeof rawAnswer === "string" && rawAnswer.trim() !== ""
                ? Number(rawAnswer)
                : null;
          const amount =
            parsed != null && Number.isFinite(parsed)
              ? parsed
              : questionKey === "prg_water_glasses" && op === "add"
                ? 1
                : null;
          const meta: Record<string, unknown> | null =
            questionKey === "prg_activity_kcal" && item.minutes != null
              ? { minutes: item.minutes }
              : null;

          const out = await writeWellbeingEntry(ctx, {
            questionKey,
            op,
            entryId: null,
            amount,
            label: item.label ?? null,
            meta,
            at: item.at ?? null,
            tz: data.tz ?? null,
          });
          anyWritten = true;
          results.push({
            source_question_key: key,
            ok: true,
            total: out.total,
            previous: out.previous,
            log_date: out.log_date,
            entry_id: out.entry_id,
          });
        } catch (err) {
          results.push({
            source_question_key: key,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      if (anyWritten) kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      let reflection_written = false;
      if (data.reflection) {
        try {
          await appendReflectionChunk(
            {
              client: ctx.client,
              userId: ctx.userId,
              organisationId: ctx.organisationId,
              agentKey: ctx.agentKey,
              surface: ctx.surface,
            },
            { text: data.reflection, tz: data.tz ?? null },
          );
          reflection_written = true;
          if (!anyWritten) kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
        } catch (err) {
          console.error("append reflection failed in write_wellbeing_answers", err);
        }
      }
      return { success: true, results, reflection_written };
    },
  },

  /**
   * DEPRECATED — prefer the `reflection` field on
   * `write_<agent>_answers` / `write_wellbeing_answers` so each user turn
   * is one tool call instead of two. Kept live for back-compat with any
   * ElevenLabs dashboard that still has `append_reflection` configured.
   * Will be removed once all agent dashboards are updated.
   */
  append_reflection: {
    inputSchema: appendReflectionSchema,
    allowedAgents: [
      "main_agent",
      "wake_up_agent",
      "meditation_agent",
      "wellbeing_agent",
      "support_agent",
      "habit_agent",
    ],
    allowedSurfaces: "*",
    auditLevel: "always",
    handler: async (ctx, input) => {
      const data = input as z.infer<typeof appendReflectionSchema>;
      const out = await appendReflectionChunk(
        {
          client: ctx.client,
          userId: ctx.userId,
          organisationId: ctx.organisationId,
          agentKey: ctx.agentKey,
          surface: ctx.surface,
        },
        { text: data.text, log_date: data.log_date ?? null, tz: data.tz ?? null },
      );
      kickAnalyticsRefresh(ctx.userId, ctx.organisationId);
      return out;
    },
  },
};

/* =================== wellbeing formulas (Deno mirror) =================== */
// Mirror of src/features/wellbeing/metrics.ts — keep in sync.

export type ActivityLevel = "sedentary" | "light" | "moderate" | "very" | "extra";
export const PAL: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};
export const FORMULA_VERSION = "wellbeing_v1_msj_2026_05";
export const GLASS_ML = 250;
export const DEFAULT_WATER_GLASSES = 8;

function clamp(x: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, x));
}

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a;
}

export function computeWellbeing(inp: {
  height_cm: number | null;
  weight_kg: number | null;
  date_of_birth: string | null;
  gender: string | null;
  activity_level: ActivityLevel | null;
  glasses_today: number;
  food_kcal_today: number;
  activity_kcal_today: number;
  mood_today: "good" | "okay" | "bad" | null;
  nutrition_goal?: "lose" | "maintain" | "gain" | null;
}) {
  const age = ageFromDob(inp.date_of_birth);
  const bmi =
    inp.height_cm && inp.weight_kg
      ? Math.round((inp.weight_kg / Math.pow(inp.height_cm / 100, 2)) * 10) / 10
      : null;
  const bmrKcal =
    inp.height_cm && inp.weight_kg && age != null
      ? Math.round(
          10 * inp.weight_kg +
            6.25 * inp.height_cm -
            5 * age +
            ((inp.gender ?? "").toLowerCase() === "female" ? -161 : 5),
        )
      : null;
  const tdeeKcal =
    bmrKcal != null ? Math.round(bmrKcal * PAL[inp.activity_level ?? "sedentary"]) : null;
  const calorieTargetKcal = tdeeKcal;
  const waterTargetGlasses = DEFAULT_WATER_GLASSES;
  const waterTargetMl = waterTargetGlasses * GLASS_ML;
  const activityTargetKcal = tdeeKcal != null ? Math.round(tdeeKcal * 0.1) : 200;

  const waterLoggedGlasses = Math.max(0, inp.glasses_today);
  const foodLoggedKcal = Math.max(0, inp.food_kcal_today);
  const activityLoggedKcal = Math.max(0, inp.activity_kcal_today);

  const hydrationPct = clamp((waterLoggedGlasses / waterTargetGlasses) * 100);
  const nutritionGoal: "lose" | "maintain" | "gain" =
    inp.nutrition_goal === "lose" || inp.nutrition_goal === "gain"
      ? inp.nutrition_goal
      : "maintain";
  // Goal-aware nutrition score: collapse the green/amber/red band into a
  // numeric percent so the weighted wellnessScore reflects the user's intent
  // instead of a symmetric ±delta around the TDEE.
  let caloriesPct: number | null = null;
  if (calorieTargetKcal && foodLoggedKcal > 0) {
    const ratio = foodLoggedKcal / calorieTargetKcal;
    caloriesPct = (() => {
      if (ratio < 0.7) return 30;
      if (nutritionGoal === "lose") {
        if (ratio <= 0.8) return 70;
        if (ratio <= 1.0) return 100;
        if (ratio <= 1.2) return 70;
        return 30;
      }
      if (nutritionGoal === "gain") {
        if (ratio < 1.0) return 70;
        if (ratio <= 1.2) return 100;
        if (ratio <= 1.4) return 70;
        return 30;
      }
      // maintain
      if (ratio < 0.9) return 70;
      if (ratio <= 1.1) return 100;
      if (ratio <= 1.3) return 70;
      return 30;
    })();
  }
  // Activity: going above target stays green (no upper cap).
  const activityPct = clamp((activityLoggedKcal / activityTargetKcal) * 100);
  const moodPct: number | null =
    inp.mood_today === "good"
      ? 100
      : inp.mood_today === "okay"
        ? 70
        : inp.mood_today === "bad"
          ? 30
          : null;

  // Weighted score over the metrics that actually have a value today.
  // Missing mood drops its 0.15 weight instead of being faked at 70, then
  // we re-normalise so the score stays on the 0–100 scale.
  const parts: Array<[number, number]> = [
    [hydrationPct, 0.3],
    [activityPct, 0.25],
  ];
  if (caloriesPct !== null) parts.push([caloriesPct, 0.3]);
  if (moodPct !== null) parts.push([moodPct, 0.15]);
  const totalWeight = parts.reduce((acc, [, w]) => acc + w, 0);
  const wellnessScore = Math.round(
    parts.reduce((acc, [v, w]) => acc + v * w, 0) / totalWeight,
  );

  return {
    profile: {
      bmi,
      bmrKcal,
      tdeeKcal,
      calorieTargetKcal,
      waterTargetMl,
      waterTargetGlasses,
      glassMl: GLASS_ML,
      activityTargetKcal,
      nutritionGoal,
    },
    today: {
      waterLoggedGlasses,
      waterLoggedMl: waterLoggedGlasses * GLASS_ML,
      foodLoggedKcal,
      activityLoggedKcal,
      mood: inp.mood_today,
    },
    rings: [
      { key: "hydration", label: "Hydration", value: Math.round(hydrationPct), target: 100 },
      { key: "calories", label: "Calories", value: caloriesPct === null ? null : Math.round(caloriesPct), target: 100 },
      { key: "activity", label: "Activity", value: Math.round(activityPct), target: 100 },
    ],
    wellnessScore,
    breakdown: {
      hydration: Math.round(hydrationPct),
      calories: caloriesPct === null ? null : Math.round(caloriesPct),
      activity: Math.round(activityPct),
      mood: moodPct === null ? null : Math.round(moodPct),
    },
    formula_version: FORMULA_VERSION,
  };
}

export function getAction(tool_key: string): ActionDefinition | null {
  return ACTIONS[tool_key] ?? null;
}

export function isSurfaceAllowed(action: ActionDefinition, surface: Surface): boolean {
  if (action.allowedSurfaces === "*") return true;
  return action.allowedSurfaces.includes(surface);
}
