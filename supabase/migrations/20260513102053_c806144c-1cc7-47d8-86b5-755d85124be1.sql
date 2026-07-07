-- Phase 1: move all classification into the analytics pipeline.

-- 0. Patch pre-existing buggy purge function (max(uuid) is not a function).
CREATE OR REPLACE FUNCTION public.purge_analytics_for_mapping(_mapping_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _obs_ids uuid[]; _org_id uuid;
BEGIN
  SELECT array_agg(id), (array_agg(organisation_id))[1]
    INTO _obs_ids, _org_id
  FROM public.analytics_observations
  WHERE analytics_mapping_id = _mapping_id;
  IF _obs_ids IS NULL OR array_length(_obs_ids, 1) IS NULL THEN RETURN; END IF;
  DELETE FROM public.analytics_insights
    WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_results
    WHERE organisation_id = _org_id AND source_observation_ids && _obs_ids;
  DELETE FROM public.analytics_observations WHERE id = ANY(_obs_ids);
END;
$function$;

-- 1. Drop reflection_notes (empty, replaced by progress_logs).
DROP TABLE IF EXISTS public.reflection_notes;

-- 2. Server-only LLM-classification cache. RLS enabled, no policies, so only
--    service role can read/write.
CREATE TABLE public.analytics_text_classifications (
  text_hash text NOT NULL,
  prompt_version integer NOT NULL DEFAULT 1,
  model text NOT NULL,
  classification_key text NOT NULL,
  confidence numeric,
  classified_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (text_hash, prompt_version, model)
);
ALTER TABLE public.analytics_text_classifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_text_classifications_classified_at
  ON public.analytics_text_classifications (classified_at DESC);

-- 3. Switch prg_mood_tags scoring from tag_count -> tag_tone_map. The
--    tg_mapping_meaning_change trigger purges old observations automatically.
UPDATE public.analytics_mappings
   SET scoring_method = 'tag_tone_map',
       signal_type    = 'tone',
       value_type     = 'category',
       scoring_config = jsonb_build_object(
         'tone_map', jsonb_build_object(
           'happy','good','calm','good','focused','good',
           'energised','good','energized','good',
           'tired','okay',
           'anxious','bad','low','bad'
         )
       )
 WHERE question_key = 'prg_mood_tags';

-- 4. New mapping for prg_reflection_summary -> llm_tone.
INSERT INTO public.analytics_mappings (
  organisation_id, question_set_key, question_key, field,
  analytics_key, analytics_label, canonical_key,
  signal_type, value_type, scoring_method, scoring_config,
  source_domain, source_table, status
)
SELECT
  o.id,
  'progress_daily_v1',
  'prg_reflection_summary',
  NULL,
  'wellness.reflection_tone',
  'Reflection tone',
  'wellness.reflection_tone',
  'tone',
  'category',
  'llm_tone',
  jsonb_build_object('model','google/gemini-2.5-flash-lite','prompt_version',1),
  'progress',
  'progress_logs',
  'active'
FROM public.organisations o
WHERE o.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM public.analytics_mappings m
    WHERE m.organisation_id = o.id AND m.question_key = 'prg_reflection_summary'
  );

-- 5. Archive the three lossy "How did your X feel?" pickers. The
--    tg_question_archived trigger purges related analytics.
UPDATE public.question_definitions
   SET status = 'archived', updated_at = now()
 WHERE key IN ('prg_hydration_status','prg_nutrition_status','prg_activity_status')
   AND status = 'active';