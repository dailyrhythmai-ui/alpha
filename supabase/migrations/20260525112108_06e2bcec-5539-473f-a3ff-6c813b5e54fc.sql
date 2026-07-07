-- 1. Drop the bridge table (no FKs, no code refs, all rows archived).
DROP TABLE IF EXISTS public.agent_question_mappings CASCADE;

-- 2. Drop the validation trigger function (table is gone; function references it).
DROP FUNCTION IF EXISTS public.tg_validate_agent_question_mapping() CASCADE;

-- 3. Rewrite purge_agent_for_org without the mapping branch.
CREATE OR REPLACE FUNCTION public.purge_agent_for_org(_org_id uuid, _agent_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _set_keys text[];
BEGIN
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

  DELETE FROM public.agent_routine_runs srr
    USING public.agent_routines sr
    WHERE srr.routine_id = sr.id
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