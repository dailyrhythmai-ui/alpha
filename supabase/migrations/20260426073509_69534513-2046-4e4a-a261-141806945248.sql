ALTER TABLE public.support_routines ADD COLUMN IF NOT EXISTS support_prompt_key text;
ALTER TABLE public.support_logs    ADD COLUMN IF NOT EXISTS support_prompt_key text;

ALTER TABLE public.support_logs RENAME COLUMN support_prompt TO support_prompt_snapshot;
ALTER TABLE public.support_logs ALTER COLUMN support_prompt_snapshot DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_support_routines_agent_prompt_key
  ON public.support_routines (agent_key, support_prompt_key);
CREATE INDEX IF NOT EXISTS idx_support_logs_agent_prompt_key
  ON public.support_logs (agent_key, support_prompt_key);