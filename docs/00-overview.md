# 00 · Overview

## What it is
Daily Rhythm is a voice-first daily check-in app. A small set of AI agents help users wake well, log progress through the day, reflect at night, and see what's actually changing over time.

## Who it's for
People who want a calm, ambient routine companion — not a productivity tracker, not a therapist, not a quantified-self dashboard. Voice-first, glass UI, one wellness score.

## Platforms
- Web (custom domain: `dailyrhythm.me`)
- iOS + Android via Capacitor (`me.dailyrhythm.app`)
- Same React build everywhere; native shell only adds push + mic permissions + deep links.

## Pricing tiers
Defined in `src/config/tiers.ts`.

| Tier | Status | Highlights |
|---|---|---|
| `free` | live | Onboarding, Aria lite, daily logging, push, 3 check-ins |
| `plus` | live | Aria full, unlimited check-ins, SMS + voice, Plus analytics |
| `pro` | coming soon | Wake/wind-down calls, calendar + weather, WhatsApp, deeper analytics |
| `ultra` | coming soon | Priority support, experimental agents, API access |

v1 ships **free only** — `SubscriptionGate` is wired but never blocks. Billing flag (`featureFlags.billingEnabled`) is off until RevenueCat is wired in on native.

## The agents
| Agent | Role | Surface |
|---|---|---|
| Aria — Onboarding | `onboarding_agent` | First-run voice flow |
| Aria — Support | `support_agent` | Cross-channel daily check-in (in-app/SMS/WhatsApp/voice) |
| Dawn | `wake_up_agent` | Morning wake call + alarm |
| Habit | `habit_agent` | Habit reminders + streak card |
| Mira | `meditation_agent` | Guided meditation prompts |
| Ellen | `wellbeing_agent` | Evening wellbeing check-in |
| Archie | `analytics_agent` | Narrative insights over the analytics pipeline |
| Anna | `feedback_agent` | In-app feedback capture |

See [06-agents.md](./06-agents.md) for the full registry, tool surface, and system prompts.

## What it is NOT
- Not a medical, legal, or financial advice service
- Not an emergency line — explicit safety copy in every Aria prompt
- Not a multi-tenant SaaS — one Supabase project per deploy/org
