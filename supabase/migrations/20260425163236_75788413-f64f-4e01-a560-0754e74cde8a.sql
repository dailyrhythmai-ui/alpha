
-- analytics_agents
CREATE TABLE public.analytics_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  agent_key text NOT NULL,
  name text NOT NULL,
  purpose text,
  scope text NOT NULL CHECK (scope IN ('focused','daily','weekly')),
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, agent_key)
);

ALTER TABLE public.analytics_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agents readable in org"
  ON public.analytics_agents FOR SELECT TO authenticated
  USING (organisation_id = current_organisation_id() AND status = 'active');

CREATE POLICY "Admins insert agents"
  ON public.analytics_agents FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins update agents"
  ON public.analytics_agents FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id())
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins delete agents"
  ON public.analytics_agents FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE TRIGGER analytics_agents_updated_at
  BEFORE UPDATE ON public.analytics_agents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- analytics_agent_versions
CREATE TABLE public.analytics_agent_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.analytics_agents(id) ON DELETE CASCADE,
  organisation_id uuid NOT NULL,
  version int NOT NULL,
  model text NOT NULL,
  system_prompt text NOT NULL,
  output_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  guidance jsonb NOT NULL DEFAULT '{}'::jsonb,
  temperature numeric,
  max_tokens int,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agent_id, version)
);

ALTER TABLE public.analytics_agent_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agent versions readable in org"
  ON public.analytics_agent_versions FOR SELECT TO authenticated
  USING (organisation_id = current_organisation_id());

CREATE POLICY "Admins insert agent versions"
  ON public.analytics_agent_versions FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins update agent versions"
  ON public.analytics_agent_versions FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id())
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins delete agent versions"
  ON public.analytics_agent_versions FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE TRIGGER analytics_agent_versions_updated_at
  BEFORE UPDATE ON public.analytics_agent_versions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX analytics_agent_versions_agent_active_idx
  ON public.analytics_agent_versions (agent_id, status, version DESC);

-- FK from insights to a specific prompt version
ALTER TABLE public.analytics_insights
  ADD CONSTRAINT analytics_insights_prompt_version_fk
  FOREIGN KEY (prompt_version_id)
  REFERENCES public.analytics_agent_versions(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS analytics_insights_prompt_version_idx
  ON public.analytics_insights (prompt_version_id);

CREATE INDEX IF NOT EXISTS analytics_insights_dedupe_idx
  ON public.analytics_insights (organisation_id, user_id, dedupe_key, prompt_version_id)
  WHERE generated_by IN ('ai_summary','ai_agent');

-- Trigger: archiving a version archives its AI insights
CREATE OR REPLACE FUNCTION public.tg_agent_version_archived()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'archived' AND OLD.status <> 'archived' THEN
    UPDATE public.analytics_insights
       SET status = 'archived', updated_at = now()
     WHERE prompt_version_id = NEW.id
       AND generated_by IN ('ai_summary','ai_agent')
       AND status = 'active';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER analytics_agent_versions_archive
  AFTER UPDATE ON public.analytics_agent_versions
  FOR EACH ROW EXECUTE FUNCTION public.tg_agent_version_archived();
