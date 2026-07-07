
-- ============================================================================
-- 1. Extend analytics spine with cross-domain tagging
-- ============================================================================

ALTER TABLE public.analytics_mappings
  ADD COLUMN IF NOT EXISTS source_domain text NOT NULL DEFAULT 'progress',
  ADD COLUMN IF NOT EXISTS source_table text,
  ADD COLUMN IF NOT EXISTS support_routine_key text;

ALTER TABLE public.analytics_observations
  ADD COLUMN IF NOT EXISTS source_domain text NOT NULL DEFAULT 'progress',
  ADD COLUMN IF NOT EXISTS source_table text,
  ADD COLUMN IF NOT EXISTS source_record_id uuid;

ALTER TABLE public.analytics_results
  ADD COLUMN IF NOT EXISTS source_domain text NOT NULL DEFAULT 'progress',
  ADD COLUMN IF NOT EXISTS related_source_domain text,
  ADD COLUMN IF NOT EXISTS relationship_scope text NOT NULL DEFAULT 'within_domain';

ALTER TABLE public.analytics_insights
  ADD COLUMN IF NOT EXISTS source_domain text NOT NULL DEFAULT 'progress',
  ADD COLUMN IF NOT EXISTS related_source_domain text,
  ADD COLUMN IF NOT EXISTS relationship_scope text NOT NULL DEFAULT 'within_domain';

CREATE INDEX IF NOT EXISTS idx_analytics_observations_domain
  ON public.analytics_observations (organisation_id, user_id, source_domain, log_date);

CREATE INDEX IF NOT EXISTS idx_analytics_results_scope
  ON public.analytics_results (organisation_id, user_id, relationship_scope, window_end);

-- ============================================================================
-- 2. support_routines
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.support_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  agent_key text NOT NULL DEFAULT 'support_agent',
  routine_key text NOT NULL,
  support_type text NOT NULL DEFAULT 'general',
  support_prompt text NOT NULL,
  channel text NOT NULL DEFAULT 'in_app',
  phone_number text,
  scheduled_time time,
  timezone text,
  status text NOT NULL DEFAULT 'active',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, user_id, agent_key, routine_key)
);

ALTER TABLE public.support_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own support routines"
  ON public.support_routines FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users insert own support routines"
  ON public.support_routines FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users update own support routines"
  ON public.support_routines FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users delete own support routines"
  ON public.support_routines FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE TRIGGER trg_support_routines_updated_at
  BEFORE UPDATE ON public.support_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================================
-- 3. support_logs (raw responses to support prompts)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.support_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  support_routine_id uuid REFERENCES public.support_routines(id) ON DELETE SET NULL,
  agent_key text NOT NULL DEFAULT 'support_agent',
  routine_key text NOT NULL,
  support_type text NOT NULL DEFAULT 'general',
  support_prompt text NOT NULL,
  response_type text NOT NULL DEFAULT 'text',
  answer jsonb NOT NULL,
  channel text NOT NULL DEFAULT 'in_app',
  log_date date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  captured_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own support logs"
  ON public.support_logs FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users insert own support logs"
  ON public.support_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users update own support logs"
  ON public.support_logs FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users delete own support logs"
  ON public.support_logs FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE INDEX IF NOT EXISTS idx_support_logs_user_date
  ON public.support_logs (organisation_id, user_id, log_date DESC);

CREATE TRIGGER trg_support_logs_updated_at
  BEFORE UPDATE ON public.support_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================================
-- 4. support_reminder_runs (delivery bookkeeping)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.support_reminder_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  support_routine_id uuid REFERENCES public.support_routines(id) ON DELETE CASCADE,
  channel text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  provider text,
  provider_message_id text,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  error text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_reminder_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own reminder runs"
  ON public.support_reminder_runs FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE INDEX IF NOT EXISTS idx_reminder_runs_due
  ON public.support_reminder_runs (status, scheduled_for);

CREATE TRIGGER trg_support_reminder_runs_updated_at
  BEFORE UPDATE ON public.support_reminder_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================================
-- 5. Cross-domain relationships view
-- ============================================================================

CREATE OR REPLACE VIEW public.analytics_cross_domain_relationships AS
SELECT *
FROM public.analytics_results
WHERE result_type = 'relationship'
  AND relationship_scope = 'cross_domain'
  AND status = 'active';

-- ============================================================================
-- 6. Register support_agent in agents table
-- ============================================================================

INSERT INTO public.agents (key, name, role, provider, channels, kind, persona, tagline, description, orb_variant, mode, tier)
VALUES (
  'support_agent',
  'aria',
  'Support agent — daily check-ins and reminders',
  'elevenlabs',
  ARRAY['in_app','sms','whatsapp','voice'],
  'realtime',
  'A warm, brief support companion that checks in once a day with a single question.',
  'Daily support check-ins',
  'Sends a daily check-in via your chosen channel and analyses your responses alongside your progress.',
  'default',
  'voice',
  'free'
)
ON CONFLICT DO NOTHING;
