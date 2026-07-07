# 13 · Rebuild From Scratch

Recreate Daily Rhythm end-to-end. Each step references the doc that owns the detail.

## Phase 0 — Project shell
1. New TanStack Start v1 project on Lovable (React 19, Vite 7, Tailwind v4).
2. Enable Lovable Cloud (managed Supabase).
3. Confirm `src/routes/__root.tsx`, `src/routes/index.tsx`, `src/router.tsx` exist.
4. Set up `src/styles.css` with `oklch()` semantic tokens — see [04-design-system.md](./04-design-system.md).

## Phase 1 — Data model
1. Migrations for identity tables: `user_profiles` (with `timezone`), `user_preferences`, `user_subscriptions`, `user_roles` + `app_role` enum + `has_role()` SECURITY DEFINER.
2. Question tables: `question_sets`, `question_set_items`, `question_definitions`, `question_options`.
3. Agent tables: `agents`, `agent_provider_links`, `agent_runtime_configs`, `agent_knowledge_sources`, `agent_tool_calls`, `agent_routines`, `agent_routine_runs`, `agent_sessions`. (No `agent_transcripts` / `support_logs` — structured agent answers go to `progress_logs`.)
4. Notifications: `notifications`, `notification_deliveries`, `notification_preferences`, `device_tokens`.
5. Analytics: `progress_logs`, `analytics_observations`, `analytics_results`, `analytics_insights`, `analytics_mappings`, `analytics_agents`, `analytics_agent_versions`, `agent_daily_metrics`.
6. Triggers: `tg_seed_notification_prefs`, `tg_create_default_subscription`, `tg_validate_support_question_mapping`, `tg_mapping_meaning_change`, `set_agents_updated_at`.
7. RLS per [03-data-model.md](./03-data-model.md) §RLS posture.

## Phase 2 — Auth
1. Email + password; **no anonymous**. Email verification on.
2. Add Google OAuth via `supabase--configure_social_auth`.
3. Wire `attachSupabaseAuth` into `src/start.ts` `functionMiddleware`. See [08-auth-and-roles.md](./08-auth-and-roles.md).
4. `authenticated.tsx` gate route (session + onboarding check, wraps `AppShell`); flat sibling routes for home/progress/analytics/support/profile/settings/etc.
5. Insert first admin row into `user_roles`.

## Phase 3 — Design system
1. Build `src/design-system/`: `GlassSheet`, `GlassDialog`, `GlassPopover`, `AppButton`, `AppToggle`, `ProgressRing`.
2. Build `src/components/inputs/`: `TimeWheel`, `NumberWheel`, `PhoneInput`.
3. Build `src/lib/phone` (shared server + client).
4. Build `src/lib/local-date` (`todayIsoInZone`, `shiftIsoDate`) + Deno mirror at `supabase/functions/_shared/local-date.ts`.

## Phase 4 — Routing
Build the route tree from [05-routing.md](./05-routing.md). Add `errorComponent` + `notFoundComponent` to every loader-bearing route.

## Phase 5 — Onboarding
1. `src/features/onboarding/` with the Feature Contract.
2. `useOnboardingMachine` walking active `question_set`; `inputRegistry` mapping `response_type` → renderer.
3. Completion server fn writes `user_profiles`, persists `user_preferences`, seeds the user's `support_agent` routine via `src/server/features/agent/helpers.server.ts`.
4. Insert the onboarding agent row + onboarding question set.

## Phase 6 — Agents
1. Insert all agent rows into `agents`.
2. Build `supabase/functions/_shared/actions.ts` — single tool registry.
3. Deploy three edge functions: `app-data`, `agent-tool-handler`, `elevenlabs-conversation-token`.
4. Build `supabase/functions/_shared/agent-reconcile.ts` reconcile registry.
5. Ship Aria + Support system prompts to ElevenLabs dashboard. Texts in [06-agents.md](./06-agents.md).

## Phase 7 — Progress + analytics
1. Wire `write_progress_logs` per the writer rules in [06-agents.md](./06-agents.md). All structured agent answers go through this single tool — no separate transcripts writer.
2. Build per-agent Home + Progress + Analytics cards (Wake, Habit, Meditation, Wellbeing, Support).
3. Implement `analytics-refresh` edge fn — six deterministic stages + optional LLM. Pure helpers in `_shared/analytics/*.ts`.
4. Every writer calls `kickAnalyticsRefresh()`.
5. Wellness Score: 30/30/25/15 over `agent_daily_metrics`. Shared between Home + `/analytics`.

## Phase 8 — Notifications
1. Build `supabase/functions/_shared/notify.ts` + per-channel adapters.
2. Deploy `routine-trigger`, `outbound-agent`, `analytics-cron`, `notification-retry`.
3. Configure pg_cron to call `routine-trigger` every minute with `x-cron-secret`.
4. Provision FCM (Firebase project + APNs key + `FCM_SERVICE_ACCOUNT_JSON`).
5. Wire Twilio (SMS, WhatsApp, Voice). Status callbacks are handled by the `outbound-agent` Edge Function (no TanStack `/api/public/*` route).

## Phase 9 — Mobile
Follow [10-mobile-and-release.md](./10-mobile-and-release.md). Bundle ID `me.dailyrhythm.app`. Set Info.plist + Android manifest. Generate icons/splash. `cap sync`. Submit.

## Phase 10 — Polish + ship
1. Privacy + Terms routes live.
2. SEO heads on every route.
3. Run security scanner + fix high/critical.
4. Verify the release checklist in [10-mobile-and-release.md](./10-mobile-and-release.md).
5. Publish (web), submit (App Store + Play).

## Done
The app should match the product spec in [01-product-spec.md](./01-product-spec.md), with the runtime split in [02-architecture.md](./02-architecture.md).
