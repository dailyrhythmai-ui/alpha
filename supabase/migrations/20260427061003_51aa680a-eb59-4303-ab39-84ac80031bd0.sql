-- 1. analytics_observations: progress-only FK and uniqueness no longer hold
--    once support rows live in the same table. Relax both.
ALTER TABLE public.analytics_observations
  DROP CONSTRAINT IF EXISTS analytics_observations_progress_log_fk;

ALTER TABLE public.analytics_observations
  ALTER COLUMN progress_log_id DROP NOT NULL;

ALTER TABLE public.analytics_observations
  DROP CONSTRAINT IF EXISTS analytics_observations_organisation_id_user_id_progress_log_key;

-- New uniqueness keyed by source_domain + source_record_id (true canonical
-- pointer) and analytics_mapping_id (so the same support log can support
-- multiple synthetic mappings if needed).
CREATE UNIQUE INDEX IF NOT EXISTS analytics_observations_unique_source
  ON public.analytics_observations
  (organisation_id, user_id, source_domain, source_record_id, analytics_mapping_id);

-- Back-compat for the progress upsert path which still uses progress_log_id.
CREATE UNIQUE INDEX IF NOT EXISTS analytics_observations_unique_progress_log
  ON public.analytics_observations
  (organisation_id, user_id, progress_log_id, analytics_mapping_id)
  WHERE source_domain = 'progress' AND progress_log_id IS NOT NULL;

-- 2. analytics_results: add the uniqueness the recompute upsert assumes.
CREATE UNIQUE INDEX IF NOT EXISTS analytics_results_unique_window
  ON public.analytics_results
  (organisation_id, user_id, result_type, result_key, window_type, window_start, window_end);
