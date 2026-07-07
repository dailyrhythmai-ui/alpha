-- Drop the partial index variant; use a plain unique index that works for the
-- existing ON CONFLICT (organisation_id, user_id, progress_log_id, analytics_mapping_id).
DROP INDEX IF EXISTS public.analytics_observations_unique_progress_log;

CREATE UNIQUE INDEX IF NOT EXISTS analytics_observations_progress_log_unique
  ON public.analytics_observations (organisation_id, user_id, progress_log_id, analytics_mapping_id);
