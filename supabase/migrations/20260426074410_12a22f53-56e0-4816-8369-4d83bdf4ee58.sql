ALTER TABLE public.analytics_mappings     ADD COLUMN IF NOT EXISTS agent_key text;
ALTER TABLE public.analytics_mappings     ADD COLUMN IF NOT EXISTS support_type text;
ALTER TABLE public.analytics_mappings     ADD COLUMN IF NOT EXISTS support_prompt_key text;

ALTER TABLE public.analytics_observations ADD COLUMN IF NOT EXISTS agent_key text;
ALTER TABLE public.analytics_observations ADD COLUMN IF NOT EXISTS support_type text;
ALTER TABLE public.analytics_observations ADD COLUMN IF NOT EXISTS support_prompt_key text;

ALTER TABLE public.analytics_results      ADD COLUMN IF NOT EXISTS agent_key text;
ALTER TABLE public.analytics_results      ADD COLUMN IF NOT EXISTS support_type text;
ALTER TABLE public.analytics_results      ADD COLUMN IF NOT EXISTS support_prompt_key text;

ALTER TABLE public.analytics_insights     ADD COLUMN IF NOT EXISTS agent_key text;
ALTER TABLE public.analytics_insights     ADD COLUMN IF NOT EXISTS support_type text;

CREATE INDEX IF NOT EXISTS idx_analytics_obs_agent
  ON public.analytics_observations (user_id, source_domain, agent_key, log_date);
CREATE INDEX IF NOT EXISTS idx_analytics_results_agent
  ON public.analytics_results (user_id, source_domain, agent_key, window_end);
CREATE INDEX IF NOT EXISTS idx_analytics_insights_agent
  ON public.analytics_insights (user_id, source_domain, agent_key, status);