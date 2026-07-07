
-- 1. organisations: restrict SELECT to current org
DROP POLICY IF EXISTS "Organisations are readable by authenticated users" ON public.organisations;
CREATE POLICY "Org members can read their organisation"
  ON public.organisations FOR SELECT
  TO authenticated
  USING (id = public.current_organisation_id());

-- 2. agent_runtime_configs: admin-only SELECT
DROP POLICY IF EXISTS "Runtime configs readable by authenticated" ON public.agent_runtime_configs;
CREATE POLICY "Admins read runtime configs"
  ON public.agent_runtime_configs FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'org_admin'::app_role));

-- 3. agent_provider_links: admin-only SELECT
DROP POLICY IF EXISTS "Provider links readable by authenticated" ON public.agent_provider_links;
CREATE POLICY "Admins read provider links"
  ON public.agent_provider_links FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'org_admin'::app_role));

-- 4. Drop anon access on org-scoped reference tables
DROP POLICY IF EXISTS "Knowledge sources readable in org" ON public.agent_knowledge_sources;
CREATE POLICY "Knowledge sources readable in org"
  ON public.agent_knowledge_sources FOR SELECT
  TO authenticated
  USING ((organisation_id = public.current_organisation_id()) AND (status = 'active'));

DROP POLICY IF EXISTS "Mappings readable" ON public.agent_question_mappings;
CREATE POLICY "Mappings readable"
  ON public.agent_question_mappings FOR SELECT
  TO authenticated
  USING ((organisation_id = public.current_organisation_id()) AND (status = 'active'));

DROP POLICY IF EXISTS "Mappings are readable" ON public.analytics_mappings;
CREATE POLICY "Mappings are readable"
  ON public.analytics_mappings FOR SELECT
  TO authenticated
  USING ((organisation_id = public.current_organisation_id()) AND (status = 'active'));

DROP POLICY IF EXISTS "Question definitions are readable" ON public.question_definitions;
CREATE POLICY "Question definitions are readable"
  ON public.question_definitions FOR SELECT
  TO authenticated
  USING ((organisation_id = public.current_organisation_id()) AND (status = 'active'));

-- 5. Revoke EXECUTE on internal SECURITY DEFINER helpers
-- (called by triggers/server-side only; never from client SQL)
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_org(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_mapping(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_analytics_for_question(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_agent_for_org(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_validate_observation_mapping() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_agent_version_archived() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_question_archived() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_mapping_meaning_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_create_default_subscription() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_seed_notification_prefs() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_validate_agent_question_mapping() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at() FROM PUBLIC, anon, authenticated;
-- has_role and current_organisation_id MUST stay callable - they're used inside RLS policies.
