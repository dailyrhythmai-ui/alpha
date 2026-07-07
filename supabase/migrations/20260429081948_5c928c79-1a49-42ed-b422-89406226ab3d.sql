
-- 1) Agent ownership on question_sets
ALTER TABLE public.question_sets
  ADD COLUMN IF NOT EXISTS owner_agent_key text NULL;

-- 2) Mapping table
CREATE TABLE IF NOT EXISTS public.agent_question_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  agent_key text NOT NULL,
  source_question_set_key text NOT NULL,
  source_question_key text NOT NULL,
  target_table text NOT NULL,
  target_question_set_key text NULL,
  target_question_key text NULL,
  analytics_canonical_key text NULL,
  status text NOT NULL DEFAULT 'active',
  source_type text NOT NULL DEFAULT 'system_seeded',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS agent_question_mappings_active_unique
  ON public.agent_question_mappings (organisation_id, agent_key, source_question_set_key, source_question_key)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS agent_question_mappings_lookup
  ON public.agent_question_mappings (agent_key, source_question_set_key, status);

ALTER TABLE public.agent_question_mappings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Mappings readable" ON public.agent_question_mappings;
CREATE POLICY "Mappings readable"
  ON public.agent_question_mappings
  FOR SELECT
  TO anon, authenticated
  USING (organisation_id = current_organisation_id() AND status = 'active');

DROP POLICY IF EXISTS "Admins insert mappings" ON public.agent_question_mappings;
CREATE POLICY "Admins insert mappings"
  ON public.agent_question_mappings
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

DROP POLICY IF EXISTS "Admins update mappings" ON public.agent_question_mappings;
CREATE POLICY "Admins update mappings"
  ON public.agent_question_mappings
  FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id())
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

DROP POLICY IF EXISTS "Admins delete mappings" ON public.agent_question_mappings;
CREATE POLICY "Admins delete mappings"
  ON public.agent_question_mappings
  FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

-- updated_at trigger
DROP TRIGGER IF EXISTS trg_agent_question_mappings_updated ON public.agent_question_mappings;
CREATE TRIGGER trg_agent_question_mappings_updated
  BEFORE UPDATE ON public.agent_question_mappings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 3) Validation trigger for mapping shape
CREATE OR REPLACE FUNCTION public.tg_validate_agent_question_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.target_table NOT IN ('progress_logs','support_logs') THEN
    RAISE EXCEPTION 'agent_question_mappings.target_table must be progress_logs or support_logs (got %)', NEW.target_table;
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
$$;

DROP TRIGGER IF EXISTS trg_validate_agent_question_mapping ON public.agent_question_mappings;
CREATE TRIGGER trg_validate_agent_question_mapping
  BEFORE INSERT OR UPDATE ON public.agent_question_mappings
  FOR EACH ROW EXECUTE FUNCTION public.tg_validate_agent_question_mapping();

-- 4) Generic agent purge function
CREATE OR REPLACE FUNCTION public.purge_agent_for_org(_org_id uuid, _agent_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _set_keys text[];
BEGIN
  -- Mappings owned by this agent
  DELETE FROM public.agent_question_mappings
   WHERE organisation_id = _org_id AND agent_key = _agent_key;

  -- Question sets owned by this agent (capture keys, then cascade)
  SELECT array_agg(key) INTO _set_keys
  FROM public.question_sets
  WHERE organisation_id = _org_id AND owner_agent_key = _agent_key;

  IF _set_keys IS NOT NULL THEN
    -- Delete set items + question_definitions referenced exclusively by these sets is risky;
    -- we only delete the sets themselves (and their items). Definitions stay (they may be reused).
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

  -- NOTE: progress_logs rows authored via this agent stay — they are real
  -- progress data (source = agent_key). Same for analytics_observations /
  -- analytics_results derived from them.
END;
$$;
