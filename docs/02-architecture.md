# 02 · Architecture

## High-level map

```text
┌─────────────────────────────────────────────────────────────┐
│  React 19 + TanStack Start v1 (Vite 7, Tailwind v4)         │
│   ├─ src/routes/             file-based routing             │
│   ├─ src/features/<name>/    feature modules (contract)     │
│   ├─ src/design-system/      glass surfaces, AppButton      │
│   ├─ src/components/inputs/  TimeWheel, PhoneInput, …       │
│   └─ src/modules/            agents, analytics, settings    │
└────────────┬────────────────────────────────────────────────┘
             │ createServerFn (auth via attachSupabaseAuth)
┌────────────▼────────────────────────────────────────────────┐
│  TanStack server functions     (UI reads/writes, onboarding)│
└────────────┬────────────────────────────────────────────────┘
             │ Supabase JS (RLS as user) / admin (service role)
┌────────────▼────────────────────────────────────────────────┐
│  Lovable Cloud (managed Supabase)                           │
│   Postgres · Auth · Edge Functions · Storage                │
└────────────┬────────────────────────────────────────────────┘
             │
   ┌─────────┴────────────────┬──────────────┬──────────────┐
   ▼                          ▼              ▼              ▼
ElevenLabs        Twilio (SMS/WA/Voice)   FCM/APNs       Lovable AI
realtime agents                          (push)          Gateway (LLM)
```

## Runtime split

| Concern | Runtime | Why |
|---|---|---|
| App reads & writes (UI) | TanStack `createServerFn` | User auth context, fast, typed |
| Onboarding | TanStack server fns | Needs auth, never webhook |
| Cron + dispatch | Edge Functions | Run without a user; isolated |
| External webhooks | Edge Functions | Stable URL; signature-verified |
| Voice agent tools | Edge Function `agent-tool-handler` | Verified by `x-agent-secret` |
| Analytics refresh | Edge Function `analytics-refresh` | Service-role; fire-and-forget |

## Three edge functions
1. `app-data` — JWT-verified read/write surface (rarely used; most app data goes via TanStack).
2. `agent-tool-handler` — receives ElevenLabs tool calls; verified by `x-agent-secret`. Reads/writes via service role.
3. `elevenlabs-conversation-token` — JWT-verified; mints conversation tokens for the in-app agent shell.

Plus dispatch fns: `routine-trigger`, `outbound-agent`, `analytics-refresh`, `analytics-cron`, `notification-retry`.

## Supabase clients

| Import | Use | Key |
|---|---|---|
| `@/integrations/supabase/client` | Browser auth + realtime | publishable |
| `@/integrations/supabase/auth-middleware` (`requireSupabaseAuth`) | Server fns; RLS as user | publishable + bearer |
| `@/integrations/supabase/client.server` | Admin (server only) | service role |

## Request flow — typical UI write
```text
component → useServerFn(saveX) → attachSupabaseAuth adds bearer
       → requireSupabaseAuth middleware → supabase (RLS as user) → row
       → fire-and-forget kickAnalyticsRefresh()
```

## Request flow — voice tool call
```text
ElevenLabs → POST /functions/v1/agent-tool-handler  (x-agent-secret)
       → resolve user from token → actions.ts dispatch
       → write_progress_logs / write_agent_routines / etc.
       → kickAnalyticsRefresh()
```

## Request flow — daily check-in (cron)
```text
pg_cron (1 min) → routine-trigger (x-cron-secret)
   → load active agent_routines, due-in-tz, dedup vs agent_routine_runs
   → outbound-agent → notify.ts → channel adapter (push/sms/whatsapp/voice/in_app)
   → notifications + notification_deliveries rows
```

## Folder layout
See [`README.md`](../README.md) at the repo root for the full repo map. Key conventions:
- Every feature under `src/features/<name>/` follows the Feature Contract (see [04-design-system.md](./04-design-system.md) + [06-agents.md](./06-agents.md)).
- Reserved names: `components/`, `hooks/`, `adapter.ts`, `machine.ts`, `index.ts`, `types.ts`, `README.md`.
- Shared agent code lives in `supabase/functions/_shared/` (Deno) — Deno can't import from `src/`.
