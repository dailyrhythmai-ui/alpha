
-- 1) Lock down analytics_agent_versions reads to org admins
DROP POLICY IF EXISTS "Agent versions readable in org" ON public.analytics_agent_versions;

CREATE POLICY "Admins read agent versions"
  ON public.analytics_agent_versions
  FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'org_admin'::app_role)
    AND organisation_id = current_organisation_id()
  );

-- 2) Revoke execute on internal SECURITY DEFINER helpers from PUBLIC/anon/authenticated.
--    These are only invoked by triggers or by service-role/edge code, never by clients.
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_org(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_mapping(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_question(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_agent_for_org(uuid, text) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.tg_attach_default_organisation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_agent_version_archived() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_validate_observation_mapping() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_question_archived() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_mapping_meaning_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_create_default_subscription() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_seed_notification_prefs() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at() FROM PUBLIC, anon, authenticated;

-- has_role and current_organisation_id are intentionally left executable to
-- authenticated because RLS policies call them as the requesting role.
