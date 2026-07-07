CREATE UNIQUE INDEX IF NOT EXISTS analytics_insights_unique_dedupe
  ON public.analytics_insights (organisation_id, user_id, dedupe_key);
