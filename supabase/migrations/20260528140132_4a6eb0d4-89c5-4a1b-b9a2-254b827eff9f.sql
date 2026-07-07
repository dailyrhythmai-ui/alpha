-- Purge orphan analytics_observations (progress log already gone)
DELETE FROM public.analytics_observations o
 WHERE o.progress_log_id IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM public.progress_logs p WHERE p.id = o.progress_log_id
   );

-- Re-add cascade FK from observations → progress_logs (idempotent)
ALTER TABLE public.analytics_observations
  DROP CONSTRAINT IF EXISTS analytics_observations_progress_log_fk;

ALTER TABLE public.analytics_observations
  ADD CONSTRAINT analytics_observations_progress_log_fk
  FOREIGN KEY (progress_log_id)
  REFERENCES public.progress_logs(id)
  ON DELETE CASCADE;