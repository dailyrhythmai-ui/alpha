// routine-trigger — simple cron-driven scheduler.
//
// Flow:
//   pg_cron (every minute) -> routine-trigger -> sendNotification() in-process
//
// Responsibilities:
//   1. Load active agent_routines
//   2. Check if due in user's timezone (HH:MM or HH:MM:SS)
//   3. Dedup against agent_routine_runs (±60s window, post-edit)
//   4. Call sendNotification() directly for each due routine
//   5. Record outcome into agent_routine_runs
//
// Manual "send now" supported via POST { force: true, user_id }.
//
// AUTH: deployed with verify_jwt = false. Caller (pg_cron / scheduler) MUST
// send `x-cron-secret: <CRON_SECRET>`, verified via constant-time compare.
// Fails closed if CRON_SECRET env is missing.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendNotification, type NotificationChannel } from "../_shared/notify.ts";
import { buildRoutineTitleBody } from "../_shared/routine-copy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

function checkCronSecret(req: Request): boolean {
  const provided = req.headers.get("x-cron-secret") ?? "";
  const enc = new TextEncoder();
  const a = enc.encode(provided);
  const b = enc.encode(CRON_SECRET);
  if (CRON_SECRET.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface RoutineRow {
  id: string;
  organisation_id: string;
  user_id: string;
  agent_key: string;
  routine_key: string;
  // Canonical model: context + custom_text + context_key.
  context: string | null;
  custom_text: string | null;
  context_key: string | null;
  channel: string;
  scheduled_time: string | null; // HH:MM:SS from pg `time`
  timezone: string | null;
  status: string;
  updated_at: string | null;
}

function parseHHMM(s: string | null): { h: number; m: number } | null {
  if (!s) return null;
  const match = s.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return null;
  return { h, m };
}

/** Validate an IANA timezone string. Returns null if not usable. */
function safeZone(tz: string | null | undefined): string | null {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

function localNow(tz: string, now = new Date()): { h: number; m: number; dayKey: string } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    h: parseInt(get("hour"), 10),
    m: parseInt(get("minute"), 10),
    dayKey: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

/** True if local now is within [scheduled - leadMin, scheduled + trailMin]. */
function isDue(
  scheduled: string | null,
  tz: string,
  leadMin = 2,
  trailMin = 0,
  now = new Date(),
): boolean {
  const s = parseHHMM(scheduled);
  if (!s) return false;
  const { h, m } = localNow(tz, now);
  const diff = h * 60 + m - (s.h * 60 + s.m);
  return diff >= -leadMin && diff <= trailMin;
}

/** UTC ISO for "today at HH:MM in tz" — used to bound dedup window. */
function scheduledUtcTodayMs(scheduled: string, tz: string, now = new Date()): number {
  const s = parseHHMM(scheduled)!;
  const { dayKey } = localNow(tz, now);
  const naive = new Date(
    `${dayKey}T${String(s.h).padStart(2, "0")}:${String(s.m).padStart(2, "0")}:00Z`,
  );
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(naive);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const asLocal = Date.UTC(
    parseInt(get("year"), 10),
    parseInt(get("month"), 10) - 1,
    parseInt(get("day"), 10),
    parseInt(get("hour"), 10),
    parseInt(get("minute"), 10),
    parseInt(get("second"), 10),
  );
  const offset = asLocal - naive.getTime();
  return naive.getTime() - offset;
}

async function dispatchRoutine(r: RoutineRow): Promise<{
  status: "delivered" | "failed" | "skipped";
  provider: string;
  provider_message_id: string | null;
  error: string | null;
}> {
  // Direct in-process dispatch — no second HTTP hop, no second auth surface.
  // (Previously: POST /functions/v1/outbound-agent → sendNotification.)
  try {
    const { title, body } = buildRoutineTitleBody({
      agent_key: r.agent_key,
      routine_key: r.routine_key,
      context: r.context,
      custom_text: r.custom_text,
    });
    const { deliveries } = await sendNotification(sb, {
      user_id: r.user_id,
      organisation_id: r.organisation_id,
      kind: "support_reminder",
      title,
      body,
      data: {
        agent_key: r.agent_key,
        routine_key: r.routine_key,
        context: r.context,
        context_key: r.context_key,
      },
      channels: [r.channel as NotificationChannel],
      source: {
        routine_id: r.id,
        agent_key: r.agent_key,
        routine_key: r.routine_key,
        context: r.context,
        custom_text: r.custom_text,
        context_key: r.context_key,
      },
    });
    const d = deliveries[0];
    if (!d) {
      return {
        status: "failed",
        provider: r.channel,
        provider_message_id: null,
        error: "no_delivery",
      };
    }
    return {
      status: d.status,
      provider: d.provider ?? r.channel,
      provider_message_id: d.provider_message_id,
      error: d.error,
    };
  } catch (err) {
    return {
      status: "failed",
      provider: r.channel,
      provider_message_id: null,
      error: (err as Error).message,
    };
  }
}

async function recordRun(
  r: RoutineRow,
  result: {
    status: string;
    provider: string;
    provider_message_id: string | null;
    error: string | null;
  },
) {
  await sb.from("agent_routine_runs").insert({
    organisation_id: r.organisation_id,
    user_id: r.user_id,
    routine_id: r.id,
    channel: r.channel,
    status: result.status,
    provider: result.provider,
    provider_message_id: result.provider_message_id,
    dispatched_at: new Date().toISOString(),
    error: result.error,
    metadata: {
      agent_key: r.agent_key,
      routine_key: r.routine_key,
      context_key: r.context_key,
    },
  } as any);
}

async function runDue(opts: { force?: boolean; userId?: string } = {}) {
  const { force = false, userId } = opts;

  let q = sb
    .from("agent_routines")
    .select(
      "id, organisation_id, user_id, agent_key, routine_key, context, custom_text, context_key, channel, scheduled_time, timezone, status, updated_at",
    )
    .eq("status", "active");
  if (userId) q = q.eq("user_id", userId);

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  // Skip routines whose owning agent has been admin-disabled.
  // This is the same gate `agent-tool-handler` and `elevenlabs-conversation-token`
  // already enforce — keeps support modular: flip `agents.status` and the whole
  // routine pipeline stops.
  const allRoutines = (data ?? []) as RoutineRow[];
  const agentKeys = Array.from(new Set(allRoutines.map((r) => r.agent_key)));
  let activeAgentSet = new Set<string>(agentKeys);
  if (agentKeys.length > 0) {
    const { data: agentRows } = await sb.from("agents").select("key, status").in("key", agentKeys);
    activeAgentSet = new Set(
      ((agentRows ?? []) as { key: string; status: string }[])
        .filter((a) => a.status === "active")
        .map((a) => a.key),
    );
  }
  const routines = allRoutines.filter((r) => activeAgentSet.has(r.agent_key));
  const summary = {
    total: routines.length,
    attempted: 0,
    delivered: 0,
    failed: 0,
    skipped: 0,
    skip_reasons: {} as Record<string, number>,
  };
  const bumpSkip = (reason: string) => {
    summary.skipped++;
    summary.skip_reasons[reason] = (summary.skip_reasons[reason] ?? 0) + 1;
  };

  // Pre-load fallback timezones from user_profiles for any routine with a
  // missing/invalid tz. user_profiles is the source of truth — routine tz is
  // a denormalised copy that may be stale or empty for legacy rows.
  const userIdsNeedingFallback = Array.from(
    new Set(routines.filter((r) => !safeZone(r.timezone)).map((r) => r.user_id)),
  );
  const profileTzByUser = new Map<string, string | null>();
  if (userIdsNeedingFallback.length > 0) {
    const { data: profiles } = await sb
      .from("user_profiles")
      .select("user_id, timezone")
      .in("user_id", userIdsNeedingFallback);
    for (const p of (profiles ?? []) as { user_id: string; timezone: string | null }[]) {
      profileTzByUser.set(p.user_id, p.timezone);
    }
  }

  const now = new Date();

  for (const r of routines) {
    if (!r.scheduled_time && !force) {
      bumpSkip("no_scheduled_time");
      continue;
    }

    // Resolve a usable IANA timezone: routine column → profile fallback.
    // We never silently default to a region — if both are missing/invalid,
    // the routine is skipped and surfaced in skip_reasons so it can be
    // backfilled. This prevents dialling US users at UK 08:00.
    const resolvedTz = safeZone(r.timezone) ?? safeZone(profileTzByUser.get(r.user_id) ?? null);
    if (!resolvedTz) {
      if (!force) {
        bumpSkip("tz_missing");
        continue;
      }
      // In `force` mode (manual "send now") we still need *some* zone to
      // anchor the dedup window. UTC is the only safe non-regional choice.
    }
    const tz = resolvedTz ?? "UTC";

    if (!force) {
      if (!isDue(r.scheduled_time, tz, 2, 0, now)) {
        bumpSkip("outside_window");
        continue;
      }

      // Dedup: any delivered/queued run for today's scheduled instant,
      // looking back across the lead window and forward 60s.
      const ms = scheduledUtcTodayMs(r.scheduled_time!, tz, now);
      const winStart = new Date(ms - 3 * 60_000).toISOString();
      const winEnd = new Date(ms + 60_000).toISOString();
      let dedupQ = sb
        .from("agent_routine_runs")
        .select("id")
        .eq("routine_id", r.id)
        .eq("channel", r.channel)
        .in("status", ["delivered", "queued"])
        .gte("dispatched_at", winStart)
        .lte("dispatched_at", winEnd);
      if (r.updated_at) dedupQ = dedupQ.gt("dispatched_at", r.updated_at);
      const { data: existing } = await dedupQ.limit(1);
      if (existing && existing.length > 0) {
        bumpSkip("dedup");
        continue;
      }
    }

    summary.attempted++;
    const result = await dispatchRoutine(r);
    await recordRun(r, result);
    if (result.status === "delivered") summary.delivered++;
    else if (result.status === "failed") summary.failed++;
    else bumpSkip(result.error ?? "unknown");
  }

  return summary;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  if (!checkCronSecret(req)) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  try {
    let force = false;
    let userId: string | undefined;
    const url = new URL(req.url);
    if (url.searchParams.get("force") === "true") force = true;
    const qpUser = url.searchParams.get("user_id");
    if (qpUser) userId = qpUser;

    if (req.method === "POST") {
      const text = await req.text();
      if (text) {
        try {
          const body = JSON.parse(text);
          if (body?.force === true) force = true;
          if (typeof body?.user_id === "string") userId = body.user_id;
        } catch {
          /* ignore */
        }
      }
    }

    const summary = await runDue({ force, userId });
    console.log("[routine-trigger]", { ...summary, force, userId });
    return new Response(JSON.stringify({ ok: true, ...summary }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[routine-trigger] error", err);
    return new Response(JSON.stringify({ ok: false, error: (err as Error).message }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
