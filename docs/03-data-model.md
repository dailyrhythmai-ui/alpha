# 03 · Data Model

One Postgres database per deploy. No multi-tenant tables.

## Identity
| Table | Purpose |
|---|---|
| `user_profiles` | One row per user; identity, onboarding flag, **timezone** |
| `user_preferences` | Static onboarding answers (e.g. `usual_wake_up_time`) |
| `user_roles` | RBAC; never store role on `user_profiles` |
| `user_subscriptions` | Tier + status; seeded `free` on signup |
| `user_feedback` | In-app feedback submissions |
| `organisations` | Tenant placeholder (future multi-org) |

## Roles (RBAC)
```sql
create type public.app_role as enum ('org_admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
```
Always check via `has_role()` — never join `user_roles` directly in policies (recursion).

## Questions
- `question_sets` — versioned named sets
- `question_set_items` — membership + ordering
- `question_definitions` — canonical question (key, prompt, response_type)
- `question_options` — choices for select/multi-select

Add a question with no code change: insert into definitions → options → set_items.

## Agents
- `agents` — single source of truth per deploy (idempotent seed). Columns include `key`, `role`, `name`, `provider`, `kind`, `channels`, `input_types`, `tools` (JSONB), `status`, `persona`, `tagline`, `description`, `orb_variant`, `tier`, `mode`, `config` (JSONB).
- `agent_provider_links` — per-agent external IDs (e.g. ElevenLabs agent id) decoupled from the agent row.
- `agent_runtime_configs` — runtime overrides (prompt fragments, voice settings, model).
- `agent_knowledge_sources` — RAG-style knowledge attachments.
- `agent_tool_calls` — audit of voice tool invocations.

`tool_count` is derived (`tools.length`) in `src/features/agents/adapter.ts`.

## Support spine
- `agent_routines` — scheduled check-in (`agent_key`, `routine_key`, `channel`, `scheduled_time`, `tz`, `custom_text`)
- `agent_routine_runs` — per due-time fire, used for ±60s dedup
- `agent_sessions` — conversation envelope per attempt

There is intentionally **no** `agent_transcripts` / `support_logs` table. All structured agent answers land in `progress_logs` via `write_progress_logs` (single writer pathway — see [06-agents.md](./06-agents.md)). Free-form support text is summarised into `prg_*` keys, not stored separately.

## Notifications
- `notifications` — every dispatched notification
- `notification_deliveries` — one row per attempted channel (`delivered`/`failed`/`skipped`)
- `notification_preferences` — per `(user_id, channel)`, seeded on signup, quiet-hours per channel
- `device_tokens` — registered from Capacitor shell

## Analytics
- `analytics_observations` — normalised from logs (carries `source_domain`)
- `analytics_results` — trend / distribution / frequency / classification / engagement / cross-domain
- `analytics_insights` — deterministic + optional LLM narrative
- `analytics_mappings` — signal → `scoring_method` + `value_type`; trigger `tg_mapping_meaning_change` purges historical results
- `analytics_agents` / `analytics_agent_versions` — LLM insight agent config
- `agent_daily_metrics` — shared between Home wellness score and analytics

## Logs
- `progress_logs` — daily progress answers (the analytics-bound truth)
- `audit_log` — per-user event stream

## `prg_*` keys
Single canonical list — never invent new keys at runtime. See [07-progress-and-analytics.md](./07-progress-and-analytics.md) and [06-agents.md](./06-agents.md) §Allowed Progress Keys.

## `log_date` rule
Always the user's LOCAL calendar day.

Resolution order: `user_profiles.timezone` → tz hint from request → UTC.

Single sources of truth:
- App + server: `@/lib/local-date` → `todayIsoInZone`, `shiftIsoDate`
- Edge Functions (Deno): `supabase/functions/_shared/local-date.ts`

**Never** write `new Date().toISOString().slice(0,10)` for a `log_date`.

## RLS posture
Every user-owned table:
- `select` / `insert` / `update` / `delete` where `user_id = auth.uid()`
- Admin-only tables (agents, question_definitions, …) — read for `authenticated`, write gated by `has_role(auth.uid(), 'org_admin')`
- Service-role bypass for edge functions (used sparingly; webhooks must verify signature first)

Validation: triggers, not CHECK constraints (immutability gotcha with time-based checks).
