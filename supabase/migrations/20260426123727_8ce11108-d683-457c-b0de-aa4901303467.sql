-- 1. New table: support_sessions
CREATE TABLE public.support_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organisation_id UUID NOT NULL,
  user_id UUID NOT NULL,
  support_routine_id UUID NULL,
  support_routine_run_id UUID NULL,
  agent_key TEXT NOT NULL DEFAULT 'support_agent',
  routine_key TEXT NULL,
  support_type TEXT NOT NULL DEFAULT 'general',
  channel TEXT NOT NULL DEFAULT 'in_app',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'in_progress',
  provider TEXT NULL,
  provider_session_id TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.support_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own support sessions"
  ON public.support_sessions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users insert own support sessions"
  ON public.support_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users update own support sessions"
  ON public.support_sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users delete own support sessions"
  ON public.support_sessions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE INDEX idx_support_sessions_user_started
  ON public.support_sessions (user_id, organisation_id, started_at DESC);
CREATE INDEX idx_support_sessions_routine
  ON public.support_sessions (support_routine_id);
CREATE INDEX idx_support_sessions_agent
  ON public.support_sessions (agent_key, support_type);

CREATE TRIGGER trg_support_sessions_updated_at
  BEFORE UPDATE ON public.support_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 2. Link support_logs → support_sessions (nullable)
ALTER TABLE public.support_logs
  ADD COLUMN support_session_id UUID NULL;

CREATE INDEX idx_support_logs_session
  ON public.support_logs (support_session_id);
