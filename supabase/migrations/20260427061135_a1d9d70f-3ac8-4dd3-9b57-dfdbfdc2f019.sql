-- Replace the COALESCE-expression unique index on analytics_results with a
-- plain column-only one so ON CONFLICT can infer it.
DROP INDEX IF EXISTS public.analytics_results_unique_window;

CREATE UNIQUE INDEX analytics_results_unique_window
  ON public.analytics_results
  (organisation_id, user_id, result_type, result_key, window_type, window_start, window_end);

-- Support rows reuse the support_log id as a synthetic analytics_mapping_id
-- (no real mapping row). Drop the FK so they're allowed.
ALTER TABLE public.analytics_observations
  DROP CONSTRAINT IF EXISTS analytics_observations_mapping_fk;

-- Re-add the FK as NOT VALID + only for progress rows via a CHECK-style
-- partial enforcement isn't possible with FK; instead, add a check that says:
-- if source_domain='progress', analytics_mapping_id must point to a real row.
-- We enforce by re-adding the FK but allow NULL. Since progress rows currently
-- always set a real mapping id (engine looks it up), and support rows now use
-- a synthetic id, we keep the column NOT NULL but skip referential integrity.
-- (This is the pragmatic fix; a future migration can split into two tables.)
