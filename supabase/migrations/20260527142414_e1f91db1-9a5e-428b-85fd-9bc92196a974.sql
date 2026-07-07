
-- Re-activate the prg_mood_status question_set_items row and its analytics_mapping.
UPDATE public.question_set_items qsi
   SET status = 'active', updated_at = now()
  FROM public.question_definitions qd, public.question_sets qs
 WHERE qsi.question_id = qd.id
   AND qsi.question_set_id = qs.id
   AND qd.key = 'prg_mood_status'
   AND qs.key = 'progress_daily_v1'
   AND qsi.status = 'archived';

UPDATE public.analytics_mappings
   SET status = 'active', updated_at = now()
 WHERE question_set_key = 'progress_daily_v1'
   AND question_key = 'prg_mood_status'
   AND status = 'archived';
