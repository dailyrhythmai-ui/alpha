// Web Push adapter (browser push via VAPID).
//
// Not wired yet — returns `skipped` so the dispatcher records the reason
// instead of failing. To activate:
//   1. Generate a VAPID keypair and set WEB_PUSH_PUBLIC_KEY +
//      WEB_PUSH_PRIVATE_KEY (+ WEB_PUSH_SUBJECT, e.g. mailto:hi@app.com)
//      as Supabase secrets.
//   2. Add web push subscription storage on the client (service worker +
//      pushManager.subscribe) that writes the subscription as a JSON token
//      into device_tokens with provider='web'.
//   3. Replace the body of this function with an actual web-push send
//      using the `web-push` Deno port (or raw VAPID + fetch to the
//      subscription endpoint).

// deno-lint-ignore-file no-explicit-any
import type { NotificationInput } from "./notify.ts";

export async function sendWebPush(_sb: any, _input: NotificationInput) {
  return {
    status: "skipped" as const,
    provider: "web",
    provider_message_id: null,
    error: "web_push_not_configured",
  };
}