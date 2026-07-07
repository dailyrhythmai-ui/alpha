# 05 · Routing

TanStack Router file-based routing. `src/routeTree.gen.ts` is auto-generated — never edit.

## Conventions
- Flat dot-separated naming: `settings.profile.tsx` → `/settings/profile`.
- Layout = file with `<Outlet />`. Pathless layouts prefixed with `_`.
- `__root.tsx` is the only root.

## Tree
```text
src/routes/
  __root.tsx                  shell, head, providers
  index.tsx                   public landing
  auth.tsx                    sign in / sign up (+ Google, + Apple on native)
  reset-password.tsx          password reset landing
  privacy.tsx, terms.tsx      static legal
  authenticated.tsx           gate: redirects to /auth if no session, /onboarding if incomplete; wraps in AppShell
  onboarding.tsx              first-run flow
  home.tsx                    Home
  progress.tsx                Today's log
  analytics.tsx               Trends
  support.tsx                 Support hub (Aria spine)
  agents.tsx                  agents layout (Outlet)
  agents.index.tsx            agents list
  agents.$slug.tsx            agent detail
  profile.tsx                 profile + preferences
  settings.tsx                settings
  subscription.tsx            tier / billing
  feedback.tsx                user feedback
  admin.tsx                   beforeLoad: redirects if !has_role('org_admin'); wraps in Outlet
  admin.agents.tsx            admin · agents
  admin.questions.tsx         admin · questions
  admin.support.tsx           admin · support routines
```

Flat dot-separated naming throughout — no `_authenticated/` or `_admin/` directories. The gating layouts (`authenticated.tsx`, `admin.tsx`) are plain routes whose components decide what to render; child pages are siblings at the top level. Webhooks are NOT TanStack routes — they live as Supabase Edge Functions (see [02-architecture.md](./02-architecture.md)).

## Auth-protected loaders
On this project, protected reads happen inside components via `useServerFn` + TanStack Query (see `callAuthedServerFn` in `src/lib/server-fn-auth.ts`). The `authenticated.tsx` route guards session + onboarding client-side via `supabase.auth.getSession()` before mounting `AppShell`. Do NOT call protected server fns from a public route's `loader` — they 401 during SSR / `build:dev` prerender.

## Error & not-found boundaries
Required, not optional, on every route with a loader:
- `errorComponent` — uses `useRouter()` standalone, calls `router.invalidate()` + `reset()`
- `notFoundComponent` — uses `Route.useParams()`
- Root sets `notFoundComponent` for unmatched URLs
- Router config sets `defaultErrorComponent`

## Deep links (Capacitor)
`src/lib/native.ts` registers a deep-link handler so `https://dailyrhythm.me/...` opens the installed app. App Links / Universal Links are configured per-platform (Android intent-filter + iOS associated domains). Not blocking v1 launch.

## Head / SEO
- One H1 per route. Title < 60 chars. Meta desc < 160.
- Each content route sets its own `head()` — never reuse home metadata.
- `og:image` only on leaf routes; root `head()` concatenates into every match.
- For dynamic routes, derive `og:image` from loader data.
