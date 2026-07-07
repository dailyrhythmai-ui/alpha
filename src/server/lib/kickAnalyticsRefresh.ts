// Fire-and-forget call to the `analytics-refresh` edge function from a
// TanStack server fn. Mirrors the Deno equivalent at
// `supabase/functions/_shared/analytics/kick.ts` — same URL, same body, same
// auth precedence (cron secret preferred over service-role bearer). Failures
// are swallowed so the calling write never fails because of analytics.
export function kickAnalyticsRefresh(userId: string, organisationId: string): void {
  const base = process.env.SUPABASE_URL;
  const cronSecret = process.env.CRON_SECRET?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || (!cronSecret && !key)) return;
  const authHeaders: Record<string, string> = cronSecret
    ? { "x-cron-secret": cronSecret }
    : { Authorization: `Bearer ${key!}`, apikey: key! };
  void fetch(`${base}/functions/v1/analytics-refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ user_id: userId, organisation_id: organisationId }),
  }).catch((e) => console.error("[analytics-refresh] kick failed:", e));
}