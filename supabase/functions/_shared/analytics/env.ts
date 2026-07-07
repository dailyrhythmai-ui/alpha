// Shared env + HTTP helpers for analytics-refresh.
// deno-lint-ignore-file no-explicit-any

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
export const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const JWKS_URL = Deno.env.get("SUPABASE_JWKS") ?? "";

export { corsFor } from "../cors.ts";

export const corsHeaders = {
  // analytics-refresh is an internal function called only by server code
  // (TanStack server fn or cron). Browsers should never call it directly,
  // so we deliberately do NOT advertise a cross-origin policy.
  "Access-Control-Allow-Origin": "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isCronSecretRequest(req: Request): boolean {
  return constantTimeEqual(req.headers.get("x-cron-secret") ?? "", CRON_SECRET);
}

export async function isAnalyticsRefreshAuthorized(req: Request): Promise<boolean> {
  if (isCronSecretRequest(req)) return true;
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.toLowerCase().startsWith("bearer ") ? authz.slice(7).trim() : "";
  return isServiceRoleToken(token);
}

/**
 * Returns true only when the caller proves they hold the service-role secret.
 *
 * Two accepted forms:
 *  (a) byte-for-byte match against SUPABASE_SERVICE_ROLE_KEY (covers both
 *      legacy JWT-format and new `sb_secret_*` keys without parsing).
 *  (b) a JWT whose signature verifies against SUPABASE_JWKS AND whose
 *      payload claims `role === "service_role"`. This covers the case where
 *      the caller has a service-role JWT signed by the project but its raw
 *      value differs from SERVICE_ROLE due to key rotation / format drift.
 *
 * Anything else is rejected — including unverified JWTs that merely *claim*
 * service_role in their payload.
 */
export async function isServiceRoleToken(token: string): Promise<boolean> {
  if (!token || !SERVICE_ROLE) return false;
  // (a) Direct secret match (constant-time-ish).
  if (constantTimeEqual(token, SERVICE_ROLE)) return true;
  // (b) Verified JWT fallback.
  if (!JWKS_URL || token.split(".").length !== 3) return false;
  try {
    const { jwtVerify, createRemoteJWKSet } = await import(
      "https://deno.land/x/jose@v5.9.6/index.ts"
    );
    const JWKS = createRemoteJWKSet(new URL(JWKS_URL));
    const { payload } = await jwtVerify(token, JWKS);
    return payload?.role === "service_role";
  } catch (_e) {
    return false;
  }
}
