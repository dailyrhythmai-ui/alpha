# 09 · Notifications

One unified dispatcher: `supabase/functions/_shared/notify.ts`.

## Channels
`in_app` · `push` · `sms` · `whatsapp` · `voice`

| Channel | Adapter | Provider |
|---|---|---|
| `in_app` | `notify.in_app.ts` | Postgres `notifications` table |
| `push` | `notify.push.ts` | FCM HTTP v1 (APNs key uploaded to Firebase) |
| `sms` | `notify.twilio.ts` (`sendSms`) | Twilio |
| `whatsapp` | `notify.twilio.ts` (`sendWhatsApp`) | Twilio WhatsApp |
| `voice` | `notify.voice.ts` | Twilio Voice + ElevenLabs outbound |

## Per-user controls
- `notification_preferences` — one row per `(user_id, channel)`, seeded on signup by `tg_seed_notification_prefs`. Quiet-hours per channel.
- `device_tokens` — registered from the Capacitor shell via `src/lib/device-tokens.functions.ts`.
- `notifications` + `notification_deliveries` — every dispatch persisted, one delivery per attempted channel (`delivered`/`failed`/`skipped`).

## Cron path
```text
pg_cron (every minute)
        │   x-cron-secret
        ▼
routine-trigger     load active agent_routines
        │           due-in-tz check (HH:MM[:SS])
        │           dedup vs agent_routine_runs (±60s)
        ▼
outbound-agent      per due routine
        │
        ▼
notify.ts           insert notifications + per-channel deliveries
        │
        ▼
adapter (push / sms / whatsapp / voice / in_app)
```

## `routine-trigger` auth contract (portable)
- Required header: `x-cron-secret`
- Verified against `CRON_SECRET` env via **constant-time compare**
- **Fail closed** if `CRON_SECRET` is missing
- No service-role bearer, no Vault, no secrets in migrations
- Scheduler is swappable (pg_cron / GitHub Actions / Cloud Scheduler) without changing the function

## Retry queue
`notification-retry` runs on its own schedule, picking up `notification_deliveries.status = 'failed'` and re-attempting via the same adapter with backoff. Capped retries; permanent failures stay logged for inspection.

## Push provisioning checklist
1. Firebase project created; Android app added; `google-services.json` placed in `android/app/`.
2. APNs auth key (.p8) uploaded to Firebase under the iOS app entry.
3. `FCM_SERVICE_ACCOUNT_JSON` secret added to Lovable Cloud.
4. `notify.push.ts` calls FCM HTTP v1 (the `native_push_provider_not_configured` skip replaced).
5. Capacitor shell calls `PushNotifications.register()` on cold start (already wired in `src/lib/native.ts`).
6. Resulting token uploaded via `registerDeviceToken` server fn → `device_tokens`.

## Twilio webhooks
Status callbacks are handled by Supabase Edge Functions (`outbound-agent` + `notification-retry`); inbound SMS replies route to the support thread. There is no TanStack `/api/public/*` route — all external webhooks live as Edge Functions for stable URLs and signature verification.

## ElevenLabs post-call
Webhook is the Supabase Edge Function `elevenlabs-post-call` (signature-verified). It invokes the post-call reconciler in `supabase/functions/_shared/agent-reconcile.ts`.
