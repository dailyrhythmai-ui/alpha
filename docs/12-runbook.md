# 12 · Runbook

## Local dev
```bash
npm install
npm run dev    # TanStack Start + Vite
```
Backend is managed by Lovable Cloud — no local Postgres / Supabase CLI required. Edge functions deploy automatically on push.

## Database migrations
Use the migration tool (it auto-handles approval). Files land in `supabase/migrations/` — **never edit existing files**, only add new timestamped ones.
- No CHECK constraints for time-based validation — use validation triggers.
- Never `ALTER DATABASE postgres`.
- Never touch `auth.*`, `storage.*`, `realtime.*`, `supabase_functions.*`, `vault.*`.

## Seed
Idempotent seed migrations cover:
- 13 built-in `agents` rows (`INSERT … ON CONFLICT (role) DO UPDATE`)
- Question definitions, options, sets, set items
- `notification_preferences` defaults via signup trigger

First admin (manual after first signup):
```sql
insert into user_roles (user_id, role) values ('<uuid>', 'org_admin');
```

## Build
Lovable auto-builds on save. To verify locally:
```bash
npm run build
```
Hard-fail signals: unresolved imports, duplicate routes claiming `/`, edits to `src/routeTree.gen.ts`, `src/integrations/supabase/*` autogen files.

## Publish (web)
Lovable Publish button. Stable URLs:
- Prod: `project--15cdb6c3-da2d-4a39-874b-bb1c6a1bc38e.lovable.app` + custom domain `dailyrhythm.me`
- Preview: `project--15cdb6c3-da2d-4a39-874b-bb1c6a1bc38e-dev.lovable.app`

## Mobile build
See [10-mobile-and-release.md](./10-mobile-and-release.md).

## Edge function ops
- Deploy: automatic on push.
- Logs: `supabase--edge_function_logs`.
- Health: `supabase--cloud_status` before risky operations.
- Test: `supabase--test_edge_functions` or `curl_edge_functions`.

## Common issues

| Symptom | Likely cause | Fix |
|---|---|---|
| `build:dev` 401 Unauthorized | Protected serverFn called from public route loader | Move the call into the component via `useServerFn` (no public-route loaders for protected fns on this project) |
| Aria says "logged" but no row | Tool call failed; LLM ignored failure | Check `agent_tool_calls`; reinforce tool-call discipline paragraph |
| Push not arriving on iOS | APNs key not uploaded to Firebase, or `FCM_SERVICE_ACCOUNT_JSON` missing | See push provisioning checklist |
| `routine-trigger` 401 | `CRON_SECRET` missing or mismatched header | Set env; scheduler sends `x-cron-secret` |
| Analytics drift after question edit | Mapping changed without purge | `purge_analytics_for_question` or wait for `tg_mapping_meaning_change` |
| Empty page after navigation | Parent layout missing `<Outlet />` | Add `<Outlet />` to the parent route component |

## Observability
- `agent_tool_calls` — every voice tool call (audit)
- `notification_deliveries` — per-channel result
- `audit_log` — per-user event stream
- Edge function logs via Lovable Cloud
