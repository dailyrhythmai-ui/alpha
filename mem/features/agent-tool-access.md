---
name: Agent tool access (profile vs preferences)
description: Which agents may call user_profile vs user_preferences tools; scoping rules per agent.
type: feature
---
# Agent tool access — user_profile vs user_preferences

Single source of truth: `allowedAgents` in `supabase/functions/_shared/actions.ts`.

## user_profile (read + write)
- Allowed: **main_agent** (Aria), **support_agent**.
- Forbidden: wake / habit / wellbeing / meditation. Calls return 403.
- Why: profile is identity-grade (name, phone, postcodes, timezone). Only Aria and the Support spine should mutate it.

### Canonical user_profile field list (LOCKED)
`read_user_profile` returns and `write_user_profile` accepts EXACTLY these fields. Nothing else belongs in `user_profiles`:
- Identity: `first_name`, `phone_number`
- Body: `date_of_birth`, `gender`, `height_cm`, `weight_kg`
- Locations: `home_postcode`, `home_location`, `work_postcode`, `work_location`
- System: `timezone`, `locale`
(plus read-only system fields: `user_id`, `email`, `onboarding_completed`, `onboarding_completed_at`, `created_at`, `updated_at`)

Everything else — including `activity_level`, `reminder_frequency`, onboarding answers, channel prefs, all `onb_*` keys — lives in **`user_preferences`**. Every key in `user_preferences` uses the `onb_*` (onboarding) namespace — there is no `pref_*` namespace. `activity_level` is stored as `onb_activity_level` and read by the wellbeing TDEE calc / analytics derives / wellbeing context loader from preferences, not profile.

## user_preferences (read + write)
- Allowed: **every** agent (main, wake, habit, wellbeing, meditation, support) — `READ_AGENTS`.
- Each agent scopes the `onb_*` keys it touches via its **system prompt**, not via backend allow-list. The handler does not enforce per-key ownership.
- Aria owns cross-cutting prefs; Dawn owns wake prefs; pillar agents own their own domain prefs.

## Client tool surfaces
- `useMainAgentTools` — profile + preferences.
- `useSupportAgentTools` — profile + preferences.
- `useWakeUpAgentTools` / `useHabitAgentTools` / `useMeditationAgentTools` / `useWellbeingAgentTools` — preferences only (no profile tools).

## ElevenLabs config
- Attach `read_user_preferences` + `write_user_preferences` to all 6 agents.
- Attach `read_user_profile` + `write_user_profile` to MAIN and SUPPORT only.
- Dynamic vars on every tool: `agent_key`, `user_id`. Same `x-agent-secret` header.

If you ever broaden profile access to another agent, update BOTH this file and the `allowedAgents` array.