
-- 1a. Additive columns on agents
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS agent_type text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS persona_summary text;

UPDATE public.agents SET agent_type = CASE key
  WHEN 'main_agent' THEN 'progress'
  WHEN 'support_agent' THEN 'support'
  WHEN 'analytics_agent' THEN 'analytics'
  WHEN 'feedback_agent' THEN 'feedback'
  ELSE agent_type
END
WHERE agent_type IS NULL;

UPDATE public.agents SET persona_summary = persona
WHERE persona_summary IS NULL AND persona IS NOT NULL;

-- 1b. agent_provider_links
CREATE TABLE IF NOT EXISTS public.agent_provider_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NULL,
  agent_id uuid NOT NULL,
  agent_key text NOT NULL,
  provider text NOT NULL,
  external_agent_id text NULL,
  external_voice_id text NULL,
  external_project_id text NULL,
  external_phone_number_id text NULL,
  status text NOT NULL DEFAULT 'active',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS agent_provider_links_unique
  ON public.agent_provider_links (agent_key, provider, COALESCE(organisation_id, '00000000-0000-0000-0000-000000000000'::uuid));

ALTER TABLE public.agent_provider_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Provider links readable by authenticated"
  ON public.agent_provider_links FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins insert provider links"
  ON public.agent_provider_links FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role));

CREATE POLICY "Admins update provider links"
  ON public.agent_provider_links FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role));

CREATE POLICY "Admins delete provider links"
  ON public.agent_provider_links FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role));

CREATE TRIGGER agent_provider_links_updated_at
  BEFORE UPDATE ON public.agent_provider_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 1c. agent_runtime_configs
CREATE TABLE IF NOT EXISTS public.agent_runtime_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NULL,
  agent_id uuid NOT NULL,
  agent_key text NOT NULL,
  runtime_key text NOT NULL,
  runtime_mode text NOT NULL,
  primary_provider text NOT NULL,
  llm_provider text NULL,
  llm_model text NULL,
  realtime_provider text NULL,
  tts_provider text NULL,
  tts_voice_id text NULL,
  stt_provider text NULL,
  tool_provider text NULL,
  system_prompt text NULL,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS agent_runtime_configs_unique
  ON public.agent_runtime_configs (agent_key, runtime_key, COALESCE(organisation_id, '00000000-0000-0000-0000-000000000000'::uuid));

ALTER TABLE public.agent_runtime_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Runtime configs readable by authenticated"
  ON public.agent_runtime_configs FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins insert runtime configs"
  ON public.agent_runtime_configs FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role));

CREATE POLICY "Admins update runtime configs"
  ON public.agent_runtime_configs FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role));

CREATE POLICY "Admins delete runtime configs"
  ON public.agent_runtime_configs FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role));

CREATE TRIGGER agent_runtime_configs_updated_at
  BEFORE UPDATE ON public.agent_runtime_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 1d. agent_tool_calls (audit log)
CREATE TABLE IF NOT EXISTS public.agent_tool_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  agent_id uuid NULL,
  agent_key text NOT NULL,
  provider text NOT NULL,
  support_session_id uuid NULL,
  support_log_id uuid NULL,
  tool_key text NOT NULL,
  handler_key text NULL,
  input_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL,
  error_message text NULL,
  started_at timestamptz NULL,
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agent_tool_calls_user_idx
  ON public.agent_tool_calls (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_tool_calls_session_idx
  ON public.agent_tool_calls (support_session_id);

ALTER TABLE public.agent_tool_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own tool calls"
  ON public.agent_tool_calls FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
