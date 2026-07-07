CREATE OR REPLACE FUNCTION public.tg_validate_agent_question_mapping()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.target_table <> 'progress_logs' THEN
    RAISE EXCEPTION 'agent_question_mappings.target_table must be progress_logs (got %)', NEW.target_table;
  END IF;

  IF NEW.target_question_set_key IS NULL OR NEW.target_question_key IS NULL THEN
    RAISE EXCEPTION 'progress_logs target requires target_question_set_key and target_question_key';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.question_definitions qd
     WHERE qd.organisation_id = NEW.organisation_id
       AND qd.key = NEW.target_question_key
       AND qd.status = 'active'
  ) THEN
    RAISE EXCEPTION 'target_question_key % does not match an active question_definitions row', NEW.target_question_key;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.question_sets qs
     WHERE qs.organisation_id = NEW.organisation_id
       AND qs.key = NEW.target_question_set_key
       AND qs.status = 'active'
  ) THEN
    RAISE EXCEPTION 'target_question_set_key % does not match an active question_sets row', NEW.target_question_set_key;
  END IF;

  RETURN NEW;
END;
$function$;