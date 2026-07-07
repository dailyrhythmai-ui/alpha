// analytics-cron — scheduler for the analytics-refresh pipeline.
//
// Flow:
//   pg_cron (hourly) -> analytics-cron -> for each (org, user) -> analytics-refresh
//
// `analytics-refresh` itself runs all three LLM scopes (focused / daily / weekly)
// per call and is dedupe-safe, so we don't need separate cron entries per scope —
// one hourly fan-out is enough to keep Focus dots filling near 6am/12pm/6pm,
// Daily ready by 8pm, and Weekly ready by Friday 00:00.
//
// AUTH: deployed with verify_jwt = false. Caller MUST send
// `x-cron-secret: <CRON_SECRET>` (constant-time compared). Fails closed if
// CRON_SECRET env is missing.
//
// Calls to analytics-refresh reuse the cron secret so refresh auth is stable
// across service-role key format changes / rotations.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function checkCronSecret(req: Request): boolean {
  const provided = req.headers.get("x-cron-secret") ?? "";
  const enc = new TextEncoder();
  const a = enc.encode(provided);
  const b = enc.encode(CRON_SECRET);
  if (CRON_SECRET.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

async function refreshOne(userId: string, organisationId: string) {
  const url = `${SUPABASE_URL}/functions/v1/analytics-refresh`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-cron-secret": CRON_SECRET,
    },
    body: JSON.stringify({ user_id: userId, organisation_id: organisationId }),
  });
  return { status: res.status, ok: res.ok };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST" && req.method !== "GET")
    return json(405, { error: "method_not_allowed" });
  if (!checkCronSecret(req)) return json(401, { error: "unauthorized" });

  const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Default org from the project's organisations table (single-tenant template).
  const { data: orgs, error: orgErr } = await sb
    .from("organisations")
    .select("id")
    .eq("status", "active");
  if (orgErr) return json(500, { error: "load_orgs_failed", detail: orgErr.message });

  // Profiles drive the fanout. We refresh every user with a profile; analytics-refresh
  // is a no-op for users with no logs.
  const { data: profiles, error: profErr } = await sb.from("user_profiles").select("user_id");
  if (profErr) return json(500, { error: "load_profiles_failed", detail: profErr.message });

  const orgId = (orgs?.[0] as any)?.id;
  if (!orgId) return json(200, { ok: true, processed: 0, note: "no_active_org" });

  let ok = 0,
    failed = 0;
  const errors: Array<{ user_id: string; status: number }> = [];
  for (const p of (profiles ?? []) as any[]) {
    try {
      const r = await refreshOne(p.user_id, orgId);
      if (r.ok) ok += 1;
      else {
        failed += 1;
        errors.push({ user_id: p.user_id, status: r.status });
      }
    } catch (e) {
      failed += 1;
      errors.push({ user_id: p.user_id, status: 0 });
      console.error("[analytics-cron] refresh failed:", p.user_id, e);
    }
  }

  return json(200, {
    ok: true,
    organisation_id: orgId,
    processed: ok,
    failed,
    errors: errors.slice(0, 20),
  });
});
