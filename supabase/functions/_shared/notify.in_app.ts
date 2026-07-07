// In-app notification adapter.
//
// The `notifications` row itself IS the in-app delivery — there's no separate
// provider call. Consumers (Home card, support_reminder views, realtime
// subscribers) read from `notifications` / `notification_deliveries` directly.

// deno-lint-ignore-file no-explicit-any
import type { NotificationInput } from "./notify.ts";

export async function sendInApp(_sb: any, _input: NotificationInput) {
  return {
    status: "delivered" as const,
    provider: "in_app",
    provider_message_id: null,
    error: null,
  };
}
