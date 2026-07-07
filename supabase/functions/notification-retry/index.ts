// notification-retry — retries failed deliveries with exponential backoff.
//
// Picks rows from `notification_deliveries` where:
//   status = 'failed' AND attempt < 3 AND next_retry_at <= now()
//
// Backoff: attempt 1 -> 1m, 2 -> 5m, 3 -> 30m. After 3 failures the row
// is marked 'terminal' and never retried.
//
// Auth: same `x-cron-secret` contract as routine-trigger.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { dispatchOne, type NotificationChannel } from "../_shared/notify.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const BACKOFF_MS: Record<number, number> = { 1: 60_000, 2: 5 * 60_000, 3: 30 * 60_000 };
const MAX_ATTEMPTS = 3;

function checkSecret(req: Request): boolean {
  const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
  const provided = req.headers.get("x-cron-secret") ?? "";
  const enc = new TextEncoder();
  const a = enc.encode(provided);
  const b = enc.encode(CRON_SECRET);
  if (CRON_SECRET.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!checkSecret(req)) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const nowIso = new Date().toISOString();
  const { data: rows, error } = await sb
    .from("notification_deliveries")
    .select("id, notification_id, user_id, organisation_id, channel, attempt")
    .eq("status", "failed")
    // Voice failures are terminal — never retry an outbound call. See audit #10.
    .in("channel", ["push", "in_app", "sms", "whatsapp"])
    .lt("attempt", MAX_ATTEMPTS)
    .lte("next_retry_at", nowIso)
    .limit(50);

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  const summary = { picked: rows?.length ?? 0, retried: 0, terminal: 0, failed: 0, delivered: 0 };

  for (const row of (rows ?? []) as any[]) {
    // Load the parent notification to reconstruct the dispatch input.
    const { data: notif } = await sb
      .from("notifications")
      .select("kind, title, body, data, source_routine_id")
      .eq("id", row.notification_id)
      .maybeSingle();
    if (!notif) continue;

    const data = (notif.data ?? {}) as Record<string, unknown>;
    const newAttempt = row.attempt + 1;

    // Mark the existing row as 'terminal' if we've hit max attempts.
    if (newAttempt > MAX_ATTEMPTS) {
      await sb
        .from("notification_deliveries")
        .update({ status: "terminal", next_retry_at: null })
        .eq("id", row.id);
      summary.terminal++;
      continue;
    }

    // Re-dispatch the channel adapter directly. Skip sendNotification() so
    // we do NOT create a new notifications/notification_deliveries row —
    // the original row is updated in place with the new attempt result.
    const delivery = await dispatchOne(sb, row.channel as NotificationChannel, {
      user_id: row.user_id,
      organisation_id: row.organisation_id,
      kind: notif.kind,
      title: notif.title,
      body: notif.body,
      data,
      channels: [row.channel as NotificationChannel],
      source: {
        routine_id: notif.source_routine_id ?? null,
        agent_key: (data.agent_key as string) ?? null,
        routine_key: (data.routine_key as string) ?? null,
        context: (data.context as string) ?? null,
        custom_text: (data.custom_text as string) ?? null,
        context_key: (data.context_key as string) ?? null,
      },
    });

    summary.retried++;
    if (delivery.status === "delivered") summary.delivered++;
    else summary.failed++;

    const isTerminal = delivery.status === "failed" && delivery.terminal === true;
    const backoff = BACKOFF_MS[newAttempt] ?? 30 * 60_000;
    const finalStatus =
      delivery.status === "delivered"
        ? "delivered"
        : isTerminal || newAttempt >= MAX_ATTEMPTS
          ? "terminal"
          : "failed";
    await sb
      .from("notification_deliveries")
      .update({
        attempt: newAttempt,
        status: finalStatus,
        provider: delivery.provider,
        provider_message_id: delivery.provider_message_id,
        error: delivery.error,
        dispatched_at: new Date().toISOString(),
        next_retry_at:
          finalStatus === "failed" ? new Date(Date.now() + backoff).toISOString() : null,
      })
      .eq("id", row.id);
  }

  console.log("[notification-retry]", summary);
  return new Response(JSON.stringify({ ok: true, ...summary }), {
    headers: { ...CORS, "Content-Type": "application/json" },
  });
});
