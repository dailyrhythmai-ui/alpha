# 08 · Auth & Roles

## Supabase Auth
- Email + password (no anonymous sign-ups; ever).
- Google OAuth — call `supabase--configure_social_auth` with `providers: ["google"]` whenever Google login is added.
- Apple Sign-In — required on iOS because Google is offered; rendered on `/auth` on native.
- Email auto-confirm is **off** by default. Verification is required unless the operator explicitly enables auto-confirm.

## Browser client
Always import from `@/integrations/supabase/client`. Auth listeners, realtime, OAuth redirects only.

## Server functions — auth contract
1. Define the fn with `requireSupabaseAuth` middleware:
   ```ts
   export const getThing = createServerFn({ method: 'POST' })
     .middleware([requireSupabaseAuth])
     .handler(async ({ context }) => {
       const { supabase, userId } = context
       …
     })
   ```
2. Register `attachSupabaseAuth` as a global `functionMiddleware` in `src/start.ts`:
   ```ts
   import { attachSupabaseAuth } from '@/integrations/supabase/auth-attacher'
   export const startInstance = createStart(() => ({
     requestMiddleware: [errorMiddleware],
     functionMiddleware: [attachSupabaseAuth],
   }))
   ```
3. Call from a component via `useServerFn` (NOT from a public route loader — prerender has no session and the fn 401s, failing `build:dev`).

Protected reads run from components (`useServerFn` + TanStack Query). The `authenticated.tsx` route checks session and onboarding status client-side before mounting `AppShell`. Do not call protected server fns from public route loaders — SSR has no session and the call 401s.

## RBAC
Roles are in `user_roles`, never on `user_profiles`. Checked via `has_role(auth.uid(), 'org_admin')` (SECURITY DEFINER, set search_path = public).

First admin granted manually after first signup:
```sql
insert into user_roles (user_id, role) values ('<uuid>', 'org_admin');
```

Admin-only routes live as flat `src/routes/admin.*.tsx` files under `admin.tsx`, whose `beforeLoad` calls `supabase.rpc('has_role', { _role: 'org_admin' })` and redirects otherwise.

## RLS posture
Every user-owned table:
- read/write where `user_id = auth.uid()`
- admin override via `has_role(auth.uid(), 'org_admin')` where appropriate
- service-role bypass for edge functions (webhooks must verify signature first)

## Forbidden
- Reading admin status from `localStorage` or any client storage.
- Storing role on profile/users.
- Joining `user_roles` directly in RLS (use `has_role` to avoid recursion).
- Anonymous Supabase sign-ups.
