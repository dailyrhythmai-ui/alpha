
-- 1. Rename wellbeing question_definitions keys to the prg_wellbeing_* namespace
UPDATE public.question_definitions
   SET key = 'prg_wellbeing_water_glasses', updated_at = now()
 WHERE key = 'water_glass_logged' AND status = 'active';

UPDATE public.question_definitions
   SET key = 'prg_wellbeing_food_kcal', updated_at = now()
 WHERE key = 'food_kcal_logged' AND status = 'active';

UPDATE public.question_definitions
   SET key = 'prg_wellbeing_activity_kcal', updated_at = now()
 WHERE key = 'activity_kcal_logged' AND status = 'active';

UPDATE public.question_definitions
   SET key = 'prg_wellbeing_mood', updated_at = now()
 WHERE key = 'mood_today' AND status = 'active';

-- 2. Update analytics_mappings to point at the new keys
UPDATE public.analytics_mappings
   SET question_key = 'prg_wellbeing_water_glasses', updated_at = now()
 WHERE question_key = 'water_glass_logged' AND question_set_key = 'wellbeing_daily';

UPDATE public.analytics_mappings
   SET question_key = 'prg_wellbeing_food_kcal', updated_at = now()
 WHERE question_key = 'food_kcal_logged' AND question_set_key = 'wellbeing_daily';

UPDATE public.analytics_mappings
   SET question_key = 'prg_wellbeing_activity_kcal', updated_at = now()
 WHERE question_key = 'activity_kcal_logged' AND question_set_key = 'wellbeing_daily';

UPDATE public.analytics_mappings
   SET question_key = 'prg_wellbeing_mood', updated_at = now()
 WHERE question_key = 'mood_today' AND question_set_key = 'wellbeing_daily';

-- 3. Archive the duplicate mood question on the shared progress page.
--    Wellbeing owns mood now; progress_daily_v1 no longer carries it.
UPDATE public.question_set_items qsi
   SET status = 'archived', updated_at = now()
  FROM public.question_definitions qd, public.question_sets qs
 WHERE qsi.question_id = qd.id
   AND qsi.question_set_id = qs.id
   AND qd.key = 'prg_mood_status'
   AND qs.key = 'progress_daily_v1'
   AND qsi.status = 'active';

UPDATE public.analytics_mappings
   SET status = 'archived', updated_at = now()
 WHERE question_set_key = 'progress_daily_v1'
   AND question_key = 'prg_mood_status'
   AND status = 'active';
