-- Supersede duplicate ai_focused insights, keeping only the newest per
-- (user_id, window_start, day_part). Fixes the 200-row-per-day pileup.
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY user_id, window_start, day_part
           ORDER BY created_at DESC
         ) AS rn
    FROM public.analytics_insights
   WHERE insight_type = 'ai_focused'
     AND status = 'active'
     AND window_start IS NOT NULL
     AND day_part IS NOT NULL
)
UPDATE public.analytics_insights ai
   SET status = 'superseded',
       updated_at = now()
  FROM ranked r
 WHERE ai.id = r.id
   AND r.rn > 1;