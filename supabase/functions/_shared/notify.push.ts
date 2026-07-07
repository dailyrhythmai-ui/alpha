// Push notification adapter — Expo Push API.
//
// One HTTP call serves both APNs and FCM via Expo's relay. This is the
// canonical mobile path; future "raw APNs/FCM" can be added by branching
// on `device_tokens.provider`.
//
// Docs: https://docs.expo.dev/push-notifications/sending-notifications/

// deno-lint-ignore-file no-explicit-any
import type { NotificationInput } from "./notify.ts";

const EXPO_ENDPOINT = "https://exp.host/--/api/v2/push/send";

export async function sendPush(sb: any, input: NotificationInput) {
  const { data: tokens } = await sb
    .from("device_tokens")
    .select("id, token, provider")
    .eq("user_id", input.user_id)
    .eq("status", "active");

  const all = (tokens ?? []) as { id: string; token: string; provider: string }[];
  const expoTokens = all.filter((t) => t.provider === "expo");
  const nativeTokens = all.filter((t) => t.provider === "apns" || t.provider === "fcm");

  if (expoTokens.length === 0 && nativeTokens.length === 0) {
    return {
      status: "skipped" as const,
      provider: "push",
      provider_message_id: null,
      error: "no_active_device_tokens",
    };
  }

  // Native Capacitor builds register raw APNs / FCM tokens. Sending those
  // requires either a Firebase service account (FCM HTTP v1) or an APNs
  // auth key — both are configured outside Lovable. Until those creds are
  // provided we skip cleanly so the dispatcher records the reason instead
  // of erroring. Wire `notify.fcm.ts` / `notify.apns.ts` later.
  if (expoTokens.length === 0) {
    return {
      status: "skipped" as const,
      provider: nativeTokens[0].provider,
      provider_message_id: null,
      error: "native_push_provider_not_configured",
    };
  }

  const messages = expoTokens.map((t) => ({
    to: t.token,
    title: input.title ?? undefined,
    body: input.body ?? "",
    data: input.data ?? {},
    sound: "default",
  }));

  try {
    const res = await fetch(EXPO_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(messages),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        status: "failed" as const,
        provider: "expo",
        provider_message_id: null,
        error: `Expo ${res.status}: ${JSON.stringify(j).slice(0, 300)}`,
      };
    }

    // Expo returns one ticket per message. Mark tickets with errors.
    const tickets = (j.data ?? []) as Array<{
      status: string;
      id?: string;
      details?: any;
      message?: string;
    }>;
    const revokeIds: string[] = [];
    for (let i = 0; i < tickets.length; i++) {
      const t = tickets[i];
      if (t.status === "error") {
        const errType = t.details?.error;
        if (errType === "DeviceNotRegistered") revokeIds.push(expoTokens[i].id);
      }
    }
    if (revokeIds.length > 0) {
      await sb.from("device_tokens").update({ status: "revoked" }).in("id", revokeIds);
    }

    const firstOk = tickets.find((t) => t.status === "ok");
    if (!firstOk) {
      return {
        status: "failed" as const,
        provider: "expo",
        provider_message_id: null,
        error: tickets[0]?.message ?? "all_tickets_failed",
      };
    }
    return {
      status: "delivered" as const,
      provider: "expo",
      provider_message_id: firstOk.id ?? null,
      error: null,
    };
  } catch (err) {
    return {
      status: "failed" as const,
      provider: "expo",
      provider_message_id: null,
      error: (err as Error).message,
    };
  }
}
