---
name: notification engine
description: Smart Notification contextual system — rules schedule WHEN, LLM writes WHAT, fires via shared notify.ts
type: feature
---

# Smart Notification engine

Contextual notifications fire throughout the day. The opportunistic ones
come from a SINGLE producer — the `analytics_focused` agent — and are
dispatched by the `focus_action` rule, NOT re-decided in the planner.
The planner is a pure dispatcher for those rows (no second LLM call).
User-scheduled rules (e.g. `habit_reminder` firing at the user's routine
time) still use deterministic evaluators + composeCopy.

## Per-agent specificity = `row.agent_key`, NOT separate producers
Adding notifications for a new pillar agent = extend the
`analytics_focused` prompt catalogue (one entry) + register a toggle in
`notification-agents.ts`. Do NOT add a new producer agent or a new rule.
One brain ranks across pillars per day_part; per-agent toggle gates
delivery via `row.agent_key`.

## Pipeline
```
pg_cron (every 5 min, job `notification-planner-every-5min`)
   │  x-cron-secret
   ▼
supabase/functions/notification-planner/index.ts
   │ - load active rules from `notification_rules`
   │ - for each user with profile activity in last 14d
   │ - compute local_now_min + local_date via _shared/local-date.ts
   │ - load today's notification_log for caps + dedup + 60-min spacing
   │ - load today's ai_focused rows (focus_action evaluator)
   │ - run rule evaluators (habit_reminder reads agent_routines +
   │   progress_logs; focus_action reads analytics_insights)
   │ - composeCopy() short-circuits for focus_action (copy comes
   │   straight from the ai_focused row — zero LLM calls). Other
   │   rules still call Lovable AI Gateway.
   │ - per-agent toggle/cap/spacing uses EFFECTIVE agent_key:
   │   facts.agent_key when present (focus_action), else rule.agent_key
   │ - dispatch through _shared/notify.ts (channels: ["push","in_app"])
   │ - on delivery, stamp source ai_focused row with
   │   metadata.notified_at + metadata.notified_channel
   ▼
notification_log  ← every attempt (delivered/skipped/failed) with reason
```

## Tables
- `notification_rules`: registry (rule_key, agent_key, window_start/end, default copy, trigger_doc).
- `notification_log`: per-attempt history with `UNIQUE (user_id, rule_key, local_date) WHERE status='delivered'` for dedup.
- `analytics_insights` (insight_type='ai_focused'): source of truth for
  opportunistic nudges. `metadata.notify_eligible` decides whether the
  planner may dispatch the row. `metadata.notified_at` + `notified_channel`
  are stamped after dispatch (powers the "Sent ✓" chip in the Focus card).

## Active rule set (post-unification)
- `habit_reminder` — KEPT — user-scheduled clock (agent_routines.scheduled_time).
- `focus_action` — NEW — single opportunistic dispatcher, agent_key='analytics_focused'.
- All `wb_*` rules + `habit_streak_save` — DISABLED — Focus produces them now.

## Adding a new rule
1. INSERT a row into `notification_rules` (rule_key, agent_key, window, default copy).
2. Add an evaluator `(ctx: UserCtx) => Promise<Facts | null>` to `EVALUATORS` in `notification-planner/index.ts`.
3. Redeploy `notification-planner`. No cron or schema changes needed.

## Caps & user controls
- `user_preferences.app_notifications_intensity` ∈ low|moderate|high → 3 / 6 / 10 per day global, 1 / 2 / 4 per agent.
- `user_preferences.app_notifications_enabled_<short_key>` → boolean, default true. The set of registered agents is the **notification-agents registry** (see below), NOT a string-bash of `agent_key`.
- Onboarding sets these via the single `onb_app_notifications` yes/no question; user-facing copy is "Smart notifications".
- Quiet hours come from `notification_preferences` per-channel (enforced inside `notify.ts` for EVERY channel including in_app).
- 60-min minimum spacing between any two delivered notifications per user, AND 90-min minimum spacing within the same agent (planner-side, audit #7).
- Channel adapters reuse a single `recipient` context (phone / first_name / timezone) pre-fetched once in `notify.ts` (audit #3); only `notification-retry` falls back to a per-call profile read.
- UI: Settings → Notifications (`/support`, merged page). `/nudges` redirects there (kept so old bookmarks don't 404).
- Support routines (`agent_routines` for `support_agent`) are outbound only — channels = `sms` / `whatsapp` / `voice`. In-app is owned by this engine.

## Per-agent toggle registry (contract)

Single source of truth for which agents have an "enable app notifications"
toggle: two mirror files, kept in sync:

- `supabase/functions/_shared/notification-agents.ts` (Deno, used by the planner)
- `src/lib/notification-agents.ts` (TanStack, used by `AppNotificationsCard` + onboarding mirror)

Each entry: `{ agent_key, short_key, pref_key, label, hint, default_enabled }`.
`pref_key` is always `app_notifications_enabled_<short_key>`. The planner calls
`prefKeyForAgent(rule.agent_key)`; an unregistered agent logs a warning
(`unregistered_agent`) and falls back to `default_enabled` (default `true`).

**Adding a new pillar agent's notifications:**
1. Add the entry to BOTH registry files.
2. INSERT rule rows into `notification_rules` (rule_key, agent_key, window, default copy).
3. Add evaluators to `EVALUATORS` in `notification-planner/index.ts`.
4. Redeploy `notification-planner`. The toggle appears in `/support` automatically
   and the onboarding mirror writes a row for it next time `onb_app_notifications`
   is answered.

## What this is NOT
- Not a replacement for `routine-trigger` — that fires user-scheduled reminders. This engine fires opportunistic, data-driven notifications.
- Not stored in `progress_logs` or `agent_transcripts`. Notifications are purely outbound.
- Not analytics-derived. Reads `agent_daily_metrics` and `progress_logs` directly; does NOT touch analytics_observations/results/insights.

## Deferred (future turns)
- Wake / wind-down / travel / meditation / sleep rules.
- SMS/WhatsApp/voice escalation when push isn't delivered.
- Native push (FCM HTTP v1 + APNs key) — push currently skips with `native_push_provider_not_configured` until Firebase creds land; in-app toast still ships via the realtime `useInAppNotifications` hook.
