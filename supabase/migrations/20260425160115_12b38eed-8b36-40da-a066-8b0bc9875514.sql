-- 1. LLM-ready columns on analytics_insights -----------------------------------
ALTER TABLE public.analytics_insights
  ADD COLUMN IF NOT EXISTS model_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS prompt_version_id uuid,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS dedupe_key text;

CREATE UNIQUE INDEX IF NOT EXISTS analytics_insights_dedupe_key
  ON public.analytics_insights (organisation_id, user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

-- 2. Foreign keys (cascade) ---------------------------------------------------
DO $$ BEGIN
  ALTER TABLE public.analytics_observations
    ADD CONSTRAINT analytics_observations_progress_log_fk
    FOREIGN KEY (progress_log_id) REFERENCES public.progress_logs(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.analytics_observations
    ADD CONSTRAINT analytics_observations_mapping_fk
    FOREIGN KEY (analytics_mapping_id) REFERENCES public.analytics_mappings(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.analytics_observations
    ADD CONSTRAINT analytics_observations_org_fk
    FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.analytics_results
    ADD CONSTRAINT analytics_results_org_fk
    FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.analytics_insights
    ADD CONSTRAINT analytics_insights_org_fk
    FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Hot-path indexes ---------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_progress_logs_user_date
  ON public.progress_logs (user_id, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_progress_logs_qsk_qk_field
  ON public.progress_logs (organisation_id, question_set_key, question_key, field);

CREATE INDEX IF NOT EXISTS idx_observations_mapping
  ON public.analytics_observations (analytics_mapping_id);

CREATE INDEX IF NOT EXISTS idx_mappings_lookup
  ON public.analytics_mappings (organisation_id, question_set_key, question_key, COALESCE(field, ''))
  WHERE status = 'active';

-- 4. Views over analytics_results --------------------------------------------
CREATE OR REPLACE VIEW public.analytics_trends AS
  SELECT * FROM public.analytics_results WHERE result_type = 'trend';
CREATE OR REPLACE VIEW public.analytics_relationships AS
  SELECT * FROM public.analytics_results WHERE result_type = 'relationship';
CREATE OR REPLACE VIEW public.analytics_classifications AS
  SELECT * FROM public.analytics_results WHERE result_type = 'classification';
CREATE OR REPLACE VIEW public.analytics_frequencies AS
  SELECT * FROM public.analytics_results WHERE result_type = 'frequency';

GRANT SELECT ON public.analytics_trends TO authenticated;
GRANT SELECT ON public.analytics_relationships TO authenticated;
GRANT SELECT ON public.analytics_classifications TO authenticated;
GRANT SELECT ON public.analytics_frequencies TO authenticated;

-- 5. Purge / reset helper functions ------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_analytics_for_org(_org_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.analytics_insights WHERE organisation_id = _org_id;
  DELETE FROM public.analytics_results  WHERE organisation_id = _org_id;
  DELETE FROM public.analytics_observations WHERE organisation_id = _org_id;
END; $$;

CREATE OR REPLACE FUNCTION public.purge_analytics_for_question(
  _org_id uuid, _question_set_key text, _question_key text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _obs_ids uuid[];
BEGIN
  SELECT array_agg(id) INTO _obs_ids
  FROM public.analytics_observations
  WHERE organisation_id = _org_id
    AND question_set_key = _question_set_key
    AND question_key = _question_key;
  IF _obs_ids IS NULL OR array_length(_obs_ids, 1) IS NULL THEN RETURN; END IF;
  DELETE FROM public.analytics_insights WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_results  WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_observations WHERE id = ANY(_obs_ids);
END; $$;

CREATE OR REPLACE FUNCTION public.purge_analytics_for_mapping(_mapping_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _obs_ids uuid[]; _org_id uuid;
BEGIN
  SELECT array_agg(id), max(organisation_id) INTO _obs_ids, _org_id
  FROM public.analytics_observations WHERE analytics_mapping_id = _mapping_id;
  IF _obs_ids IS NULL OR array_length(_obs_ids, 1) IS NULL THEN RETURN; END IF;
  DELETE FROM public.analytics_insights WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_results  WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_observations WHERE id = ANY(_obs_ids);
END; $$;

REVOKE ALL ON FUNCTION public.purge_analytics_for_org(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_analytics_for_question(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_analytics_for_mapping(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_analytics_for_org(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_analytics_for_question(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_analytics_for_mapping(uuid) TO service_role;

-- 6. Admin-edit safety triggers ----------------------------------------------
CREATE OR REPLACE FUNCTION public.tg_mapping_meaning_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'archived' AND OLD.status <> 'archived' THEN
      PERFORM public.purge_analytics_for_mapping(NEW.id);
    ELSIF NEW.scoring_method IS DISTINCT FROM OLD.scoring_method
       OR NEW.scoring_config  IS DISTINCT FROM OLD.scoring_config
       OR NEW.analytics_key   IS DISTINCT FROM OLD.analytics_key
       OR NEW.canonical_key   IS DISTINCT FROM OLD.canonical_key
       OR NEW.signal_type     IS DISTINCT FROM OLD.signal_type
       OR NEW.value_type      IS DISTINCT FROM OLD.value_type THEN
      PERFORM public.purge_analytics_for_mapping(NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_mapping_meaning_change ON public.analytics_mappings;
CREATE TRIGGER trg_mapping_meaning_change
  AFTER UPDATE ON public.analytics_mappings
  FOR EACH ROW EXECUTE FUNCTION public.tg_mapping_meaning_change();

CREATE OR REPLACE FUNCTION public.tg_question_archived()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _qsk text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'archived' AND OLD.status <> 'archived' THEN
    FOR _qsk IN
      SELECT DISTINCT pl.question_set_key
      FROM public.progress_logs pl
      WHERE pl.organisation_id = NEW.organisation_id AND pl.question_key = NEW.key
    LOOP
      PERFORM public.purge_analytics_for_question(NEW.organisation_id, _qsk, NEW.key);
    END LOOP;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_question_archived ON public.question_definitions;
CREATE TRIGGER trg_question_archived
  AFTER UPDATE ON public.question_definitions
  FOR EACH ROW EXECUTE FUNCTION public.tg_question_archived();