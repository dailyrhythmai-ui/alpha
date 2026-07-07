import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Org-agnostic resolver.
 *
 * Each Supabase project (one per organisation) holds exactly one active
 * organisation row. We pick the first active org by created_at — there is no
 * hardcoded slug, so the same codebase runs unchanged for every org.
 */
let cachedOrgId: string | null = null;

export async function getCurrentOrganisationId(): Promise<string> {
  if (cachedOrgId) return cachedOrgId;
  const { data, error } = await supabaseAdmin
    .from("organisations")
    .select("id")
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data?.id) {
    throw new Error(
      "No active organisation found in this database. Insert one row into public.organisations to get started.",
    );
  }
  cachedOrgId = data.id;
  return data.id;
}
