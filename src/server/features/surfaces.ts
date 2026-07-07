import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Well-known surface keys used by question_sets.surface_key.
 *
 * Page visibility for agent-backed surfaces (feedback, analytics, wake, ...)
 * is now derived from `agents.status` via useEnabledAgents — not from a
 * separate feature_surfaces table. The constants below are only for
 * question-driven surfaces (onboarding, progress_page).
 */
export const SURFACE_KEYS = {
  ONBOARDING: "onboarding",
  PROGRESS: "progress_page",
} as const;

export type EnabledSurfaces = Record<string, boolean>;

export const getEnabledSurfaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<EnabledSurfaces> => {
    const organisationId = await getCurrentOrganisationId();
    const surfaces: EnabledSurfaces = {};

    // Question-driven surfaces (onboarding, progress_page, future org sets).
    // Agent-backed pages are gated client-side via useEnabledAgents.
    const { data: questionRows, error: questionErr } = await supabaseAdmin
      .from("question_sets")
      .select("surface_key")
      .eq("organisation_id", organisationId)
      .eq("status", "active");

    if (questionErr) {
      console.error("getEnabledSurfaces (question_sets) failed:", questionErr.message);
    } else {
      for (const row of questionRows ?? []) {
        if (row.surface_key) surfaces[row.surface_key] = true;
      }
    }

    return surfaces;
  });
