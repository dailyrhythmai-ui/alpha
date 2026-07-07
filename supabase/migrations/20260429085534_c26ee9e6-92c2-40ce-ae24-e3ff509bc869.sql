-- Archive legacy support_check_in_v1 set + items + mappings.
-- The new time-windowed sets (support_morning_v1 / _afternoon_v1 / _evening_v1
-- / support_tail_v1) are the source of truth.

UPDATE public.support_question_mappings
   SET status = 'archived', updated_at = now()
 WHERE source_question_set_key = 'support_check_in_v1'
   AND status = 'active';

UPDATE public.question_set_items qsi
   SET status = 'archived', updated_at = now()
  FROM public.question_sets qs
 WHERE qsi.question_set_id = qs.id
   AND qs.key = 'support_check_in_v1'
   AND qsi.status = 'active';

UPDATE public.question_sets
   SET status = 'archived', updated_at = now()
 WHERE key = 'support_check_in_v1'
   AND status = 'active';