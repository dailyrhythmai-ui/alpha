/**
 * Per-request CORS headers based on an allowlist.
 *
 * The allowlist is built from `ALLOWED_ORIGINS` (comma-separated) plus the
 * project's own *.lovable.app / *.lovableproject.com domains and localhost.
 * If the request Origin matches, we echo it back; otherwise we fall back to
 * `null` which disables cross-origin reads in the browser.
 *
 * Cron-only edge functions (routine-trigger, analytics-cron,
 * notification-retry) intentionally do NOT import this — browsers should
 * never call them.
 */
const STATIC_ALLOWED = new Set<string>(
  (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

const ALLOWED_PATTERNS: RegExp[] = [
  /^https:\/\/[a-z0-9-]+\.lovable\.app$/i,
  /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/i,
  /^https:\/\/[a-z0-9-]+\.sandbox\.lovable\.dev$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
  // Native mobile (Capacitor / iOS WKWebView):
  /^capacitor:\/\/localhost$/i,
  /^ionic:\/\/localhost$/i,
  // Custom production domain:
  /^https:\/\/(www\.)?dailyrhythm\.me$/i,
];

function isAllowed(origin: string): boolean {
  if (STATIC_ALLOWED.has(origin)) return true;
  return ALLOWED_PATTERNS.some((re) => re.test(origin));
}

const BASE_HEADERS = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-agent-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

export function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  if (origin && isAllowed(origin)) {
    return { ...BASE_HEADERS, "Access-Control-Allow-Origin": origin };
  }
  // No Origin header (server-to-server, curl, mobile native) → no CORS needed.
  // Disallowed origin → omit Allow-Origin so the browser blocks reads.
  return BASE_HEADERS;
}

/**
 * Backwards-compat shim. Prefer `corsFor(req)` in new code so each response
 * reflects the actual request origin.
 */
export const corsHeaders = BASE_HEADERS as Record<string, string>;

export function jsonResponse(body: unknown, status = 200, req?: Request): Response {
  const headers = req ? corsFor(req) : BASE_HEADERS;
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}
