# 01 · Product Spec

Every screen, the states it can be in, and the copy tone.

## Tone of voice
Calm, warm, concise. Never clinical, pushy, or scripted. Aria responds in 1–3 short sentences, asks one question at a time, never sounds like a form. Never says "I have logged" unless the tool succeeded.

## Screens (route → purpose → key states)

### `/` — Landing / marketing
Public homepage on `dailyrhythm.me`. Hero + features + CTA to `/auth`.

### `/auth` — Sign in / sign up
Email + password and Google OAuth. Apple Sign-In is iOS-required and lives here on native. No anonymous sign-ups.

### `/onboarding` — First-run flow
Two phases:
1. **Voice intro** — ElevenLabs onboarding agent runs in isolated `ActiveAgent` shell.
2. **Question mode** — `useOnboardingMachine` walks the active `question_set`, rendering each via `inputRegistry`.
On completion: writes `user_profiles`, persists answers into `user_preferences`, seeds the user's daily `support_agent` routine.

### `/home` — Home
Wellness score ring (30/30/25/15: sleep / habits / focus / mood) + today's rhythm + per-agent Home cards (Wake, Habit, Meditation, Wellbeing, Support).

### `/progress` — Today's log
Progress questions for today grouped by pillar. `<TimeWheel>` for times, `<NumberWheel>` for counts, chip selectors for multi/single select. Each save writes a `prg_*` key.

### `/analytics` — Trends
Registry-driven pillar cards. Insight scope selectors: focus / daily / weekly / history. Good/okay/bad day strip + sub-tile arrows. Cross-domain correlations rendered as "X often follows Y".

### `/support` — Support hub
`SupportHomeCard` + `SupportProgressCard`. Lets the user change channel (in_app / sms / whatsapp / voice), scheduled time, custom text. No analytics card here (lives on `/analytics`).

### `/profile`, `/settings`, `/subscription`, `/feedback`
Profile (name, phone, timezone), preferences (usual wake-up, etc.), routines per agent, subscription tier, and feedback submission. Each is a top-level route gated by `authenticated.tsx`.

### `/agents`, `/agents/$slug`
Browse and inspect available agents (read-only catalog for users).

### `/admin`, `/admin/agents`, `/admin/questions`, `/admin/support`
Org-admin only (`has_role('org_admin')`). Manage agents, question library, support routines.

### `/privacy`, `/terms`
Static legal pages.

## Empty states
- No progress today → "You're up to date. Tap to reflect."
- No analytics yet → "Two days of logs and Archie will start spotting patterns."
- No support routine → CTA to set one up.

## Copy rules
- Times in user's local format (24h in tool calls, locale-formatted in UI).
- Phone numbers always rendered via `<PhoneInput>` / `@/lib/phone`.
- No raw "Supabase", "edge function", "JWT" surfaced to users — speak as "your account", "your data", "Lovable Cloud".
