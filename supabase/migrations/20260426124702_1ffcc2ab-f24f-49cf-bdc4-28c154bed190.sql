-- 1. Idempotency / grouping key on support_sessions
ALTER TABLE public.support_sessions
  ADD COLUMN session_key TEXT NULL;

CREATE UNIQUE INDEX idx_support_sessions_session_key_unique
  ON public.support_sessions (organisation_id, user_id, session_key)
  WHERE session_key IS NOT NULL;

-- 2. Real FK from support_logs to support_sessions
ALTER TABLE public.support_logs
  ADD CONSTRAINT support_logs_support_session_id_fkey
  FOREIGN KEY (support_session_id)
  REFERENCES public.support_sessions(id)
  ON DELETE CASCADE;
