-- Revoke EXECUTE from anon + authenticated on internal SECURITY DEFINER helpers
-- and trigger functions. Triggers fire regardless of grants, so this is safe.
DO $$
DECLARE
  fn text;
  fns text[] := ARRAY[
    'public.purge_analytics_for_org(uuid)',
    'public.purge_analytics_for_mapping(uuid)',
    'public.purge_analytics_for_question(uuid, text, text)',
    'public.purge_agent_for_org(uuid, text)',
    'public.tg_validate_observation_mapping()',
    'public.tg_agent_version_archived()',
    'public.tg_question_archived()',
    'public.tg_mapping_meaning_change()',
    'public.tg_validate_agent_question_mapping()',
    'public.tg_create_default_subscription()',
    'public.tg_seed_notification_prefs()',
    'public.update_updated_at()'
  ];
BEGIN
  FOREACH fn IN ARRAY fns LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
  END LOOP;
END $$;

-- current_organisation_id + has_role are referenced by RLS policies; ensure
-- only signed-in users can execute them (revoke from anon + public).
REVOKE ALL ON FUNCTION public.current_organisation_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_organisation_id() TO authenticated;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;