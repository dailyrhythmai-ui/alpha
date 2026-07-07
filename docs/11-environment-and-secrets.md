# 11 · Environment & Secrets

## Browser / build-time (`import.meta.env.VITE_*`)
Auto-populated by Lovable Cloud; safe to bundle.

| Var | Where read |
|---|---|
| `VITE_SUPABASE_URL` | `src/integrations/supabase/client.ts` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | same |
| `VITE_SUPABASE_PROJECT_ID` | client init |

## Server runtime (`process.env.*`) — TanStack server functions

| Var | Where read | Why |
|---|---|---|
| `SUPABASE_URL` | `auth-middleware.ts`, `client.server.ts` | Supabase REST URL |
| `SUPABASE_PUBLISHABLE_KEY` | `auth-middleware.ts` | RLS-as-user client |
| `SUPABASE_SERVICE_ROLE_KEY` | `client.server.ts` only | Admin operations |

Never read these at module scope of shared files — only inside `.handler()`.

## Edge Functions (Deno env)

| Var | Used by | Notes |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | all edge fns | service-role |
| `CRON_SECRET` | `routine-trigger`, `outbound-agent`, `analytics-cron` | constant-time compared against `x-cron-secret` header; fail closed if missing |
| `AGENT_TOOL_SECRET` | `agent-tool-handler` | compared against `x-agent-secret` |
| `ELEVENLABS_API_KEY` | conversation-token, outbound-agent | mint tokens + outbound calls |
| `ELEVENLABS_WEBHOOK_SECRET` | Edge fn `elevenlabs-post-call` | HMAC verify |
| `TWILIO_API_KEY`, `TWILIO_API_SECRET`, `TWILIO_ACCOUNT_SID` | `notify.twilio.ts`, `notify.voice.ts` | SMS/WA/voice |
| `TWILIO_SMS_NUMBER`, `TWILIO_WHATSAPP_NUMBER`, `TWILIO_VOICE_NUMBER` | same | from numbers |
| `TWILIO_WEBHOOK_AUTH_TOKEN` | Edge fn `outbound-agent` (Twilio callbacks) | signature verify |
| `FCM_SERVICE_ACCOUNT_JSON` | `notify.push.ts` | FCM HTTP v1 (APNs via Firebase) |
| `LOVABLE_API_KEY` | `analytics-refresh` LLM stage | narrative insights |

## Adding a secret
1. Discover what's available: `secrets--fetch_secrets`.
2. Add via `secrets--add_secret` (asks the user).
3. Read inside `.handler()` (server fns) or `Deno.env.get(...)` (edge fns).

## What never lives in env
- Secrets in migrations (forbidden).
- Vault references (project doesn't use Vault).
- Hard-coded API keys in code (any of them).

## Rotating
- `CRON_SECRET` — rotate by updating env in Lovable Cloud; no code change. Scheduler must re-read.
- `AGENT_TOOL_SECRET` — rotate via Lovable Cloud + ElevenLabs dashboard simultaneously.
- Supabase keys — rotate via `supabase--rotate_api_keys`.
