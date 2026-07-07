-- Rename agent_question_mappings → support_question_mappings
ALTER TABLE public.agent_question_mappings RENAME TO support_question_mappings;

-- Rename validation trigger function to match
ALTER FUNCTION public.tg_validate_agent_question_mapping() RENAME TO tg_validate_support_question_mapping;

-- Update purge_agent_for_org to reference the new table name
CREATE OR REPLACE FUNCTION public.purge_agent_for_org(_org_id uuid, _agent_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _set_keys text[];
BEGIN
  -- Mappings owned by this agent
  DELETE FROM public.support_question_mappings
   WHERE organisation_id = _org_id AND agent_key = _agent_key;

  -- Question sets owned by this agent (capture keys, then cascade)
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

  -- Agent-keyed agent spine rows
  DELETE FROM public.support_logs
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.support_routine_runs srr
    USING public.support_routines sr
    WHERE srr.support_routine_id = sr.id
      AND sr.organisation_id = _org_id
      AND sr.agent_key = _agent_key;
  DELETE FROM public.support_sessions
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.support_routines
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
  DELETE FROM public.agent_tool_calls
    WHERE organisation_id = _org_id AND agent_key = _agent_key;
END;
$function$;

-- Update the validate trigger body to reference the new error message text (function still works against new table via TG)
CREATE OR REPLACE FUNCTION public.tg_validate_support_question_mapping()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.target_table NOT IN ('progress_logs','support_logs') THEN
    RAISE EXCEPTION 'support_question_mappings.target_table must be progress_logs or support_logs (got %)', NEW.target_table;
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
      RAISE EXCEPTION 'support_logs target must have null target_question_set_key and target_question_key';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;