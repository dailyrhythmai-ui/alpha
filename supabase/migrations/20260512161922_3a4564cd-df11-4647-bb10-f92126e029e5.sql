
-- 1. Drop legacy view
DROP VIEW IF EXISTS public.support_logs;

-- 2. Rename columns
ALTER TABLE public.agent_logs RENAME COLUMN support_routine_id TO routine_id;
ALTER TABLE public.agent_logs RENAME COLUMN support_context TO context;
ALTER TABLE public.agent_logs RENAME COLUMN support_context_key TO context_key;
ALTER TABLE public.agent_logs RENAME COLUMN support_custom_text_snapshot TO custom_text_snapshot;
ALTER TABLE public.agent_logs RENAME COLUMN support_session_id TO session_id;

ALTER TABLE public.agent_routines RENAME COLUMN support_context TO context;
ALTER TABLE public.agent_routines RENAME COLUMN support_context_key TO context_key;
ALTER TABLE public.agent_routines RENAME COLUMN support_custom_text TO custom_text;

ALTER TABLE public.agent_routine_runs RENAME COLUMN support_routine_id TO routine_id;

ALTER TABLE public.agent_sessions RENAME COLUMN support_context TO context;
ALTER TABLE public.agent_sessions RENAME COLUMN support_routine_id TO routine_id;
ALTER TABLE public.agent_sessions RENAME COLUMN support_routine_run_id TO routine_run_id;

ALTER TABLE public.agent_tool_calls RENAME COLUMN support_session_id TO session_id;
ALTER TABLE public.agent_tool_calls RENAME COLUMN support_log_id TO log_id;

-- 3. Update validation trigger function (drop old name, recreate with new name)
DROP FUNCTION IF EXISTS public.tg_validate_support_question_mapping() CASCADE;

CREATE OR REPLACE FUNCTION public.tg_validate_agent_question_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.target_table NOT IN ('progress_logs','agent_logs') THEN
    RAISE EXCEPTION 'agent_question_mappings.target_table must be progress_logs or agent_logs (got %)', NEW.target_table;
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
$$;

CREATE TRIGGER tg_agent_question_mappings_validate
BEFORE INSERT OR UPDATE ON public.agent_question_mappings
FOR EACH ROW EXECUTE FUNCTION public.tg_validate_agent_question_mapping();

-- 4. Update purge_agent_for_org to use new column name
CREATE OR REPLACE FUNCTION public.purge_agent_for_org(_org_id uuid, _agent_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
$$;

-- 5. Rename RLS policies (drop+recreate with cleaner names)
DROP POLICY IF EXISTS "Users delete own support logs" ON public.agent_logs;
DROP POLICY IF EXISTS "Users insert own support logs" ON public.agent_logs;
DROP POLICY IF EXISTS "Users update own support logs" ON public.agent_logs;
DROP POLICY IF EXISTS "Users view own support logs" ON public.agent_logs;

CREATE POLICY "Users delete own agent logs" ON public.agent_logs
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users insert own agent logs" ON public.agent_logs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users update own agent logs" ON public.agent_logs
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users view own agent logs" ON public.agent_logs
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

DROP POLICY IF EXISTS "Users delete own support routines" ON public.agent_routines;
DROP POLICY IF EXISTS "Users insert own support routines" ON public.agent_routines;
DROP POLICY IF EXISTS "Users update own support routines" ON public.agent_routines;
DROP POLICY IF EXISTS "Users view own support routines" ON public.agent_routines;

CREATE POLICY "Users delete own agent routines" ON public.agent_routines
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users insert own agent routines" ON public.agent_routines
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users update own agent routines" ON public.agent_routines
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users view own agent routines" ON public.agent_routines
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

DROP POLICY IF EXISTS "Users delete own support sessions" ON public.agent_sessions;
DROP POLICY IF EXISTS "Users insert own support sessions" ON public.agent_sessions;
DROP POLICY IF EXISTS "Users update own support sessions" ON public.agent_sessions;
DROP POLICY IF EXISTS "Users view own support sessions" ON public.agent_sessions;

CREATE POLICY "Users delete own agent sessions" ON public.agent_sessions
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users insert own agent sessions" ON public.agent_sessions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users update own agent sessions" ON public.agent_sessions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE POLICY "Users view own agent sessions" ON public.agent_sessions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
