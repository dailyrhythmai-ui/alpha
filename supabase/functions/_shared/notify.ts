// Unified notification dispatcher.
//
// One entry point for every "send a notification" call across the app:
//   - support reminders (called by routine-trigger)
//   - smart notifications, system messages, insight pings (future)
//
// Responsibilities:
//   1. Insert one `notifications` row.
//   2. For each requested channel, evaluate user prefs (enabled + quiet
//      hours) and create a `notification_deliveries` row.
//   3. Dispatch via the channel adapter, update the row with the result.
//
// Channels: in_app | push | sms | whatsapp | voice
// Push uses Expo's HTTP API (single endpoint serves both APNs and FCM).

// deno-lint-ignore-file no-explicit-any
import { sendInApp } from "./notify.in_app.ts";
import { sendPush } from "./notify.push.ts";
import { sendSms, sendWhatsApp } from "./notify.twilio.ts";
import { sendVoice } from "./notify.voice.ts";

export type NotificationChannel = "in_app" | "push" | "sms" | "whatsapp" | "voice";

export interface NotificationInput {
  user_id: string;
  organisation_id: string;
  kind: string;
  title?: string | null;
  body?: string | null;
  data?: Record<string, unknown>;
  channels: NotificationChannel[];
  source?: {
    routine_id?: string | null;
    run_id?: string | null;
    // For voice/SMS support reminders we still need the agent + context,
    // so callers can pass them through `data` and the adapters pick them up.
    agent_key?: string | null;
    routine_key?: string | null;
    context?: string | null;
    custom_text?: string | null;
    context_key?: string | null;
  };
  /**
   * Optional pre-resolved recipient context. When `sendNotification` builds
   * this once and passes it down, channel adapters (Twilio, voice) skip the
   * duplicate `user_profiles` lookup. `notification-retry` can omit this and
   * the adapters fall back to a per-call DB read. See audit #3.
   */
  recipient?: {
    phone?: string | null;
    first_name?: string | null;
    timezone?: string | null;
  };
}

export interface DeliveryResult {
  channel: NotificationChannel;
  status: "delivered" | "failed" | "skipped";
  provider: string;
  provider_message_id: string | null;
  error: string | null;
  /**
   * Adapter-declared terminal flag. When true, the dispatcher will mark the
   * delivery as `status='terminal'` and clear `next_retry_at` so the
   * notification-retry worker skips it. Examples: Twilio 4xx (bad number,
   * blocked), or any channel where retrying is provably useless (voice).
   */
  terminal?: boolean;
}

function inQuietHours(start: string | null, end: string | null, nowMin: number): boolean {
  if (!start || !end) return false;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (Number.isNaN(sh) || Number.isNaN(eh)) return false;
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  if (s === e) return false;
  // Wrap-around (e.g. 22:00 → 07:00)
  if (s < e) return nowMin >= s && nowMin < e;
  return nowMin >= s || nowMin < e;
}

/** Local-now minutes-of-day in user's timezone (defaults to UTC). */
function localMinutes(tz: string | null | undefined, now = new Date()): number {
  const zone = tz || "UTC";
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    return parseInt(get("hour"), 10) * 60 + parseInt(get("minute"), 10);
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

export async function sendNotification(
  sb: any,
  input: NotificationInput,
): Promise<{ notification_id: string; deliveries: DeliveryResult[] }> {
  // 1. Insert envelope
  const { data: notif, error: notifErr } = await sb
    .from("notifications")
    .insert({
      user_id: input.user_id,
      organisation_id: input.organisation_id,
      kind: input.kind,
      title: input.title ?? null,
      body: input.body ?? null,
      data: input.data ?? {},
      source_routine_id: input.source?.routine_id ?? null,
      source_run_id: input.source?.run_id ?? null,
    })
    .select("id")
    .single();
  if (notifErr) throw new Error(`notifications insert failed: ${notifErr.message}`);
  const notification_id = notif.id as string;

  // 2. Load prefs + user timezone in parallel
  const [prefsRes, profileRes] = await Promise.all([
    sb
      .from("notification_preferences")
      .select("channel, enabled, quiet_hours_start, quiet_hours_end")
      .eq("user_id", input.user_id),
    sb
      .from("user_profiles")
      .select("timezone, phone_number, first_name")
      .eq("user_id", input.user_id)
      .maybeSingle(),
  ]);

  const prefMap = new Map<string, { enabled: boolean; qs: string | null; qe: string | null }>();
  for (const row of (prefsRes.data ?? []) as any[]) {
    prefMap.set(row.channel, {
      enabled: row.enabled,
      qs: row.quiet_hours_start,
      qe: row.quiet_hours_end,
    });
  }
  const tz = (profileRes.data?.timezone as string | null) ?? null;
  const nowMin = localMinutes(tz);

  // Pre-resolve recipient context once for ALL channels (audit #3). Adapters
  // read `input.recipient` first and only hit `user_profiles` if it's absent.
  const recipient = {
    phone: (profileRes.data?.phone_number as string | null) ?? null,
    first_name: (profileRes.data?.first_name as string | null) ?? null,
    timezone: tz,
  };
  const enriched: NotificationInput = { ...input, recipient };

  // 3. For each channel: enqueue + dispatch IN PARALLEL.
  // Each channel owns its own DB writes (one deliveries row + one update),
  // so there is no shared mutable state across channels.
  const perChannel = async (channel: NotificationChannel): Promise<DeliveryResult> => {
    const pref = prefMap.get(channel);
    let skipReason: string | null = null;
    if (pref && !pref.enabled) skipReason = "channel_disabled";
    else if (pref && inQuietHours(pref.qs, pref.qe, nowMin)) {
      // Quiet hours now apply to ALL channels including in_app (audit #6).
      // Users explicitly set quiet_hours_start/end on the in_app row; we
      // were silently ignoring it before.
      skipReason = "quiet_hours";
    }

    const { data: del } = await sb
      .from("notification_deliveries")
      .insert({
        notification_id,
        user_id: input.user_id,
        organisation_id: input.organisation_id,
        channel,
        status: skipReason ? "skipped" : "queued",
        error: skipReason,
        attempt: skipReason ? 0 : 1,
        dispatched_at: skipReason ? new Date().toISOString() : null,
      })
      .select("id")
      .single();
    const deliveryId = del?.id as string | undefined;

    if (skipReason) {
      return {
        channel,
        status: "skipped",
        provider: channel,
        provider_message_id: null,
        error: skipReason,
      };
    }

    const result = await dispatchOne(sb, channel, enriched);

    if (deliveryId) {
      // Voice failures are always terminal (no auto-retry — see audit #10).
      // Twilio adapter sets `terminal` on 4xx. Everything else gets the
      // default 60s retry window.
      const isTerminal =
        result.status === "failed" && (channel === "voice" || result.terminal === true);
      const finalStatus: string =
        result.status === "delivered"
          ? "delivered"
          : result.status === "failed"
            ? isTerminal
              ? "terminal"
              : "failed"
            : "skipped";
      await sb
        .from("notification_deliveries")
        .update({
          status: finalStatus,
          provider: result.provider,
          provider_message_id: result.provider_message_id,
          error: result.error,
          dispatched_at: new Date().toISOString(),
          next_retry_at:
            result.status === "failed" && !isTerminal
              ? new Date(Date.now() + 60_000).toISOString()
              : null,
        })
        .eq("id", deliveryId);
    }
    return { channel, ...result };
  };

  // Promise.all preserves order, so `results[i]` still maps to `channels[i]`.
  const results = await Promise.all(enriched.channels.map(perChannel));
  return { notification_id, deliveries: results };
}

/**
 * Dispatch to a single channel without touching `notifications` or
 * `notification_deliveries`. Exported so `notification-retry` can re-fire
 * a single channel against the ORIGINAL delivery row (no envelope churn).
 */
export async function dispatchOne(
  sb: any,
  channel: NotificationChannel,
  input: NotificationInput,
): Promise<Omit<DeliveryResult, "channel">> {
  switch (channel) {
    case "in_app":
      return sendInApp(sb, input);
    case "push":
      return sendPush(sb, input);
    case "sms":
      return sendSms(sb, input);
    case "whatsapp":
      return sendWhatsApp(sb, input);
    case "voice":
      return sendVoice(sb, input);
    default:
      return {
        status: "skipped",
        provider: channel,
        provider_message_id: null,
        error: "unknown_channel",
      };
  }
}
