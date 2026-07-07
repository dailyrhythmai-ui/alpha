ALTER TABLE public.agent_tool_calls
  ADD COLUMN IF NOT EXISTS provider_session_id TEXT;

CREATE INDEX IF NOT EXISTS idx_agent_tool_calls_user_provider_session
  ON public.agent_tool_calls (user_id, provider_session_id)
  WHERE provider_session_id IS NOT NULL;