
-- Phase 1: Rename support_* spine tables to agent_* and create
-- auto-updatable compatibility views so existing code keeps working
-- unchanged. Column renames are intentionally deferred to a later pass.

BEGIN;

-- 1. Rename tables (preserves OIDs, FKs, indexes, RLS policies, triggers,
--    and realtime publication membership).
ALTER TABLE public.support_routines          RENAME TO agent_routines;
ALTER TABLE public.support_routine_runs      RENAME TO agent_routine_runs;
ALTER TABLE public.support_sessions          RENAME TO agent_sessions;
ALTER TABLE public.support_logs              RENAME TO agent_logs;
ALTER TABLE public.support_question_mappings RENAME TO agent_question_mappings;

-- 2. Update purge_agent_for_org to reference the new table names.
CREATE OR REPLACE FUNCTION public.purge_agent_for_org(_org_id uuid, _agent_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _set_keys text[];
BEGIN
  DELETE FROM public.agent_question_mappings
   WHERE organisation_id = _org_id AND agent_key = _agent_key;

  SELECT array_agg(key) INTO _set_keys
  FROM public.question_sets
  WHERE organisation_id = _org_id AND owner_agent_key = _agent_key;

  IF _set_keys IS NOT NULL THEN
    DELETE FROM public.question_set_items qsi
      USING public.question_sets qs
      WHERE qsi.question_set_id = qs.id
        AND qs.organisation_id = _org_id
        AND qs.owner_agent_key = _agent_key;

    DELETE FROM public.question_sets
      WHERE organisation_id = _org_id AND owner_agent_key = _agent_key;
  END IF;

  DELETE FROM public.agent_logs
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.agent_routine_runs srr
    USING public.agent_routines sr
    WHERE srr.support_routine_id = sr.id
      AND sr.organisation_id = _org_id
      AND sr.agent_key = _agent_key;
  DELETE FROM public.agent_sessions
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.agent_routines
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.agent_tool_calls
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
END;
$function$;

-- 3. Update validation trigger function to accept either legacy
--    'support_logs' or new 'agent_logs' as the target_table value.
CREATE OR REPLACE FUNCTION public.tg_validate_support_question_mapping()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.target_table NOT IN ('progress_logs','support_logs','agent_logs') THEN
    RAISE EXCEPTION 'agent_question_mappings.target_table must be progress_logs, support_logs or agent_logs (got %)', NEW.target_table;
  END IF;

  IF NEW.target_table = 'progress_logs' THEN
    IF NEW.target_question_set_key IS NULL OR NEW.target_question_key IS NULL THEN
      RAISE EXCEPTION 'progress_logs target requires target_question_set_key and target_question_key';
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.question_definitions qd
      WHERE qd.organisation_id = NEW.organisation_id
        AND qd.key = NEW.target_question_key
        AND qd.status = 'active'
    ) THEN
      RAISE EXCEPTION 'target_question_key % does not match an active question_definitions row', NEW.target_question_key;
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.question_sets qs
      WHERE qs.organisation_id = NEW.organisation_id
        AND qs.key = NEW.target_question_set_key
        AND qs.status = 'active'
    ) THEN
      RAISE EXCEPTION 'target_question_set_key % does not match an active question_sets row', NEW.target_question_set_key;
    END IF;
  ELSE
    IF NEW.target_question_set_key IS NOT NULL OR NEW.target_question_key IS NOT NULL THEN
      RAISE EXCEPTION 'agent_logs target must have null target_question_set_key and target_question_key';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Create auto-updatable compatibility views so existing
--    `from('support_*')` callers keep working until code is migrated.
--    security_invoker=true makes views inherit RLS from underlying tables.
CREATE VIEW public.support_routines
  WITH (security_invoker = true)
  AS SELECT * FROM public.agent_routines;

CREATE VIEW public.support_routine_runs
  WITH (security_invoker = true)
  AS SELECT * FROM public.agent_routine_runs;

CREATE VIEW public.support_sessions
  WITH (security_invoker = true)
  AS SELECT * FROM public.agent_sessions;

CREATE VIEW public.support_logs
  WITH (security_invoker = true)
  AS SELECT * FROM public.agent_logs;

CREATE VIEW public.support_question_mappings
  WITH (security_invoker = true)
  AS SELECT * FROM public.agent_question_mappings;

-- Grant the same access on views as on the renamed tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_routines          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_routine_runs      TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_sessions          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_logs              TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_question_mappings TO authenticated;

GRANT SELECT ON public.support_routines, public.support_routine_runs,
                public.support_sessions, public.support_logs,
                public.support_question_mappings TO anon;

COMMIT;
