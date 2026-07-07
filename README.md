# Daily Rhythm

A calm, voice-first daily check-in app. AI agents help you wake well, log progress through the day, reflect at night, and see what's actually changing over time.

- Web: [dailyrhythm.me](https://dailyrhythm.me)
- iOS + Android: `me.dailyrhythm.app` (Capacitor)

## Stack

| Layer | Choice |
|---|---|
| Framework | TanStack Start v1 (React 19, file-based routing, server fns) |
| Build | Vite 7 |
| Styling | Tailwind v4 via `src/styles.css` (semantic `oklch` tokens) |
| Backend | Lovable Cloud (managed Supabase): Postgres + Auth + Edge Functions |
| Voice | ElevenLabs realtime agents |
| Mobile | Capacitor (iOS + Android) |
| Push | FCM HTTP v1 (APNs via Firebase) |
| Messaging | Twilio (SMS / WhatsApp / Voice) |
| AI Gateway | Lovable AI Gateway (Gemini, GPT) for narrative insights |

## Quick start

```bash
npm install
npm run dev
```

Backend is managed by Lovable Cloud — no local Postgres or Supabase CLI needed. Edge functions deploy automatically on push. Mobile builds: see [`docs/10-mobile-and-release.md`](./docs/10-mobile-and-release.md).

## Documentation

All deeper docs live in [`docs/`](./docs/INDEX.md). Read in numeric order to rebuild from scratch.

| # | Doc |
|---|---|
| 00 | [Overview](./docs/00-overview.md) |
| 01 | [Product Spec](./docs/01-product-spec.md) |
| 02 | [Architecture](./docs/02-architecture.md) |
| 03 | [Data Model](./docs/03-data-model.md) |
| 04 | [Design System](./docs/04-design-system.md) |
| 05 | [Routing](./docs/05-routing.md) |
| 06 | [Agents](./docs/06-agents.md) — includes Aria + Support system prompts |
| 07 | [Progress & Analytics](./docs/07-progress-and-analytics.md) |
| 08 | [Auth & Roles](./docs/08-auth-and-roles.md) |
| 09 | [Notifications](./docs/09-notifications.md) |
| 10 | [Mobile & Release](./docs/10-mobile-and-release.md) — includes App Store + Play listing |
| 11 | [Environment & Secrets](./docs/11-environment-and-secrets.md) |
| 12 | [Runbook](./docs/12-runbook.md) |
| 13 | [Rebuild From Scratch](./docs/13-rebuild-from-scratch.md) |
