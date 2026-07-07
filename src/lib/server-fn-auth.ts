import { supabase } from "@/integrations/supabase/client";

/**
 * Calls a TanStack `createServerFn`-defined function with the current
 * Supabase session's `Authorization: Bearer <access_token>` header attached.
 *
 * Why this exists: the browser fetch that TanStack uses to invoke server
 * functions does NOT automatically forward the Supabase access token, so
 * any server function guarded by `requireSupabaseAuth` returns 401 when
 * called via the default `fn(...)` invocation. The 401 is surfaced as a raw
 * `Response` instance which React renders as `Error: [object Response]`.
 *
 * Contract:
 * - If there is no active session, the call is skipped and `null` is
 *   returned. Callers should treat that as "not signed in yet".
 * - If the caller has already supplied an `Authorization` header in
 *   `args.headers`, it is preserved verbatim and we do NOT overwrite it
 *   with the current session token. This lets advanced callers mint and
 *   forward their own bearer (e.g. service-to-service or tests).
 * - Otherwise the current session's access token is attached and the
 *   underlying server fn is invoked with the merged args.
 *
 * Usage:
 *   await callAuthedServerFn(getOnboardingStatus);
 *   await callAuthedServerFn(syncTimezone, { data: { timezone: tz } });
 *   await callAuthedServerFn(adminAction, {
 *     data: { id },
 *     headers: { Authorization: `Bearer ${customToken}` }, // preserved
 *   });
 */
// We deliberately use `any` for the server-fn parameter: TanStack's
// `createServerFn().handler(...)` returns a heavily-branded callable whose
// argument type varies per definition (RequiredFetcher / OptionalFetcher),
// so a narrower constraint forces every call site to add `as unknown as`
// casts. The caller's `args` is still type-checked here, and the return
// value keeps its precise `TResult`.

export async function callAuthedServerFn<TResult>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fn: (args?: any) => Promise<TResult>,
  args?: { data?: unknown; headers?: HeadersInit },
): Promise<TResult | null> {
  // Short-circuit: don't overwrite an Authorization header the caller
  // already set. Use the Headers API so we handle every HeadersInit shape
  // (plain object, array of tuples, Headers instance) correctly.
  const incomingHeaders = new Headers(args?.headers ?? {});
  if (incomingHeaders.has("Authorization")) {
    return fn(args);
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const headers: HeadersInit = {
    ...(args?.headers ?? {}),
    Authorization: `Bearer ${token}`,
  };
  return fn({ ...(args ?? {}), headers });
}
