// Fire-and-forget call to `analytics-refresh` from another Deno edge fn.
// Mirrors `src/server/lib/kickAnalyticsRefresh.ts` (Node side). Auth
// precedence: cron secret preferred over service-role bearer. Errors are
// swallowed; when an EdgeRuntime waitUntil is available we extend the
// invoking request so the kick survives the response.
// deno-lint-ignore-file no-explicit-any
import { SUPABASE_URL, SERVICE_ROLE, CRON_SECRET } from "./env.ts";

export function kickAnalyticsRefresh(userId: string, organisationId: string): void {
  if (!CRON_SECRET && !SERVICE_ROLE) return;
  const authHeaders: Record<string, string> = CRON_SECRET
    ? { "x-cron-secret": CRON_SECRET }
    : { Authorization: `Bearer ${SERVICE_ROLE}`, apikey: SERVICE_ROLE };
  const p = fetch(`${SUPABASE_URL}/functions/v1/analytics-refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ user_id: userId, organisation_id: organisationId }),
  }).catch((e) => console.error("[analytics-refresh] kick failed:", e));
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(p);
}