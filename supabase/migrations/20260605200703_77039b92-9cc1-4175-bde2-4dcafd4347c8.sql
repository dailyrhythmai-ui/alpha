
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id, insight_type, window_start
           ORDER BY created_at DESC, id DESC
         ) AS rn
  FROM public.analytics_insights
  WHERE insight_type IN ('ai_daily','ai_weekly')
    AND status = 'active'
)
UPDATE public.analytics_insights ai
   SET status = 'superseded',
       updated_at = now()
  FROM ranked r
 WHERE ai.id = r.id
   AND r.rn > 1;
