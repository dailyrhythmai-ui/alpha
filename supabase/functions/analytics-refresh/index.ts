// Single canonical analytics-refresh runtime for a (user, org). Refreshes the
// FULL analytics spine in one pass. This is the only place this pipeline
// runs; all callers fire-and-forget to this function.
//
// CANONICAL CONTRACT (updated 2026-05-23):
//   `progress_logs` is the ONLY analytics source. Every per-day fact about
//   the user lives there with `source ∈ {manual, agent, derived}` and is
//   normalised through `analytics_mappings`. legacy transcript storage has been removed; structured agent answers live in progress_logs
//   transcript memory only — never read by this pipeline.
//
// Callers:
//   - Aria voice agent edge fn after write_progress_logs / write_agent_questions
//   - manual progress save TanStack server fn (fire-and-forget)
//   - manual support save TanStack server fn (fire-and-forget)
//   - daily cron route, which fans out per (org, user)
//
// Auth: Supabase service-role key in the Authorization header (verify_jwt off).
// Body: { user_id, organisation_id, options?: { skip_llm?, scope? } }
//
// Pipeline (all stages best-effort, errors logged per-stage, response 200):
//   1. normalize recent progress_logs → analytics_observations
//   2. run per-agent derives → write derived tone rows back to progress_logs
//   3. re-normalize progress_logs to pick up the derived rows
//   4. recompute analytics_results (trend / distribution / frequency /
//      classification / engagement (overall + per-agent) / relationships
//      including within- and cross-agent Pearson)
//   5. generate deterministic analytics_insights
//   6. (optional) generate LLM narrative insights
//
// Implementation lives in ../_shared/analytics/*. This file is a thin
// orchestrator: env/auth/request parsing → pipeline → response.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import {
  SUPABASE_URL,
  SERVICE_ROLE,
  corsFor,
  json,
  CRON_SECRET,
  isAnalyticsRefreshAuthorized,
} from "../_shared/analytics/env.ts";
import { SOURCE_NORMALIZERS } from "../_shared/analytics/normalizers.ts";
import { recomputeAnalytics } from "../_shared/analytics/progress.ts";
import { generateDeterministicInsights } from "../_shared/analytics/insights.ts";
import { generateLLMInsights, LOVABLE_API_KEY } from "../_shared/analytics/llm-insights.ts";
import { runAgentDerives } from "../_shared/analytics/derives/runner.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsFor(req) });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  // Internal-only. Prefer x-cron-secret so app/edge callers are not coupled to
  // service-role key format/rotation; keep service-role bearer support for
  // older deployed callers.
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.toLowerCase().startsWith("bearer ") ? authz.slice(7).trim() : "";
  if (!(await isAnalyticsRefreshAuthorized(req))) {
    // Diagnostic — values logged only on rejection; never includes the secret itself.
    const envKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const providedCronSecret = req.headers.get("x-cron-secret") ?? "";
    console.warn(
      `[analytics-refresh] auth reject tokenLen=${token.length} tokenPrefix=${token.slice(0, 4)} envLen=${envKey.length} envPrefix=${envKey.slice(0, 4)} cronLen=${providedCronSecret.length} cronEnvLen=${CRON_SECRET.length}`,
    );
    return json(401, { error: "unauthorized" });
  }

  let body: {
    user_id?: string;
    organisation_id?: string;
    options?: { skip_llm?: boolean; scope?: "focused" | "daily" | "weekly" | "all" };
  };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const userId = body.user_id;
  const organisationId = body.organisation_id;
  if (!userId || !organisationId)
    return json(400, { error: "user_id_and_organisation_id_required" });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

  const out: Record<string, unknown> = { user_id: userId, organisation_id: organisationId };

  try {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 30);
    const sinceIso = since.toISOString().slice(0, 10);

    // ── SOURCE NORMALIZER REGISTRY ─────────────────────────────────────────
    // Each entry adapts ONE source-domain table → analytics_observations.
    // Adding a new domain (e.g. medication_doses, sleep_sessions) is one
    // registry entry + one normalize<X>Logs() function in
    // ../_shared/analytics/normalizers.ts. We do NOT add entries for tables
    // that don't exist yet.
    const normalised: Record<string, number | { error: string }> = {};
    for (const entry of SOURCE_NORMALIZERS) {
      try {
        const ids = await entry.loadRecentIds(admin, { userId, organisationId, sinceIso });
        normalised[entry.domain] = await entry.normalize(admin, ids);
      } catch (e) {
        console.error(`[analytics-refresh] ${entry.domain} normalize failed:`, e);
        normalised[entry.domain] = { error: (e as Error).message };
      }
    }
    out.normalised = normalised;

    // Per-agent derives. Each registry entry (wellbeing today; wake / habit
    // / meditation / travel are stubs) reads its declared progress_logs +
    // progress_logs inputs, recomputes numeric metrics (cached in
    // agent_daily_metrics) and writes derived tone rows back into
    // progress_logs with source='derived'. The normal progress normalizer
    // below then turns those rows into analytics_observations — same path
    // as user/agent input, no special-case branches downstream.
    try {
      out.agent_derives = await runAgentDerives(admin, {
        userId,
        organisationId,
        sinceIso,
      });
    } catch (e) {
      console.error("[analytics-refresh] agent derives failed:", e);
      out.agent_derives = { error: (e as Error).message };
    }

    // Re-normalize progress to pick up the derived rows we just wrote.
    const progressEntry = SOURCE_NORMALIZERS.find((n) => n.domain === "progress");
    if (progressEntry) {
      try {
        const ids = await progressEntry.loadRecentIds(admin, {
          userId,
          organisationId,
          sinceIso,
        });
        out.derived_normalised = await progressEntry.normalize(admin, ids);
      } catch (e) {
        console.error("[analytics-refresh] re-normalize after derives failed:", e);
        out.derived_normalised = { error: (e as Error).message };
      }
    }

    // Wrap each stage in its own try/catch so a failure here doesn't roll
    // back the normalised observations / derives that already committed,
    // and so a single failing stage doesn't blank the response.
    try {
      out.results = (await recomputeAnalytics(admin, { userId, organisationId })).written;
    } catch (e) {
      console.error("[analytics-refresh] recompute failed:", e);
      out.results = { error: (e as Error).message };
    }

    try {
      out.insights = (await generateDeterministicInsights(admin, { userId, organisationId }))
        .written;
    } catch (e) {
      console.error("[analytics-refresh] deterministic insights failed:", e);
      out.insights = { error: (e as Error).message };
    }

    if (!body.options?.skip_llm && LOVABLE_API_KEY) {
      // Run every scope unless an explicit single scope was requested. The
      // UI Focus / Daily / Weekly tabs each consume a different `insight_type`
      // (ai_focused / ai_daily / ai_weekly), so emitting only one per refresh
      // would leave two tabs permanently empty. Each scope is independent and
      // dedupe-safe; any individual failure is captured per-scope.
      const requested = body.options?.scope;
      const scopes: Array<"focused" | "daily" | "weekly"> =
        requested && requested !== "all" ? [requested] : ["focused", "daily", "weekly"];
      const llmByScope: Record<string, unknown> = {};
      for (const scope of scopes) {
        try {
          llmByScope[scope] = await generateLLMInsights(admin, { userId, organisationId, scope });
        } catch (llmErr) {
          console.error(`[analytics-refresh] llm ${scope} failed:`, llmErr);
          llmByScope[scope] = {
            status: "failed",
            reason: String((llmErr as Error)?.message ?? llmErr),
          };
        }
      }
      out.llm = scopes.length === 1 ? llmByScope[scopes[0]] : llmByScope;
    } else {
      out.llm = { status: "skipped" };
    }

    return json(200, { ok: true, ...out });
  } catch (e) {
    console.error("[analytics-refresh] failed:", e);
    return json(200, { ok: false, error: (e as Error).message, ...out });
  }
});
