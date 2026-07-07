
-- ============================================================
-- A1. Rename dr_* tables (preserves data, RLS policies, indexes)
-- ============================================================
ALTER TABLE public.dr_user_profiles        RENAME TO user_profiles;
ALTER TABLE public.dr_user_preferences     RENAME TO user_preferences;
ALTER TABLE public.dr_question_sets        RENAME TO question_sets;
ALTER TABLE public.dr_question_set_items   RENAME TO question_set_items;
ALTER TABLE public.dr_question_definitions RENAME TO question_definitions;
ALTER TABLE public.dr_question_options     RENAME TO question_options;
ALTER TABLE public.dr_audit_log            RENAME TO audit_log;

-- Rename trigger function
ALTER FUNCTION public.dr_update_updated_at() RENAME TO update_updated_at;

-- ============================================================
-- A2. Agents registry
-- ============================================================
CREATE TABLE public.agents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text NOT NULL UNIQUE,
  name        text NOT NULL,
  role        text NOT NULL UNIQUE,
  provider    text NOT NULL,
  external_id text,
  modality    text[] NOT NULL DEFAULT ARRAY['voice']::text[],
  kind        text NOT NULL DEFAULT 'realtime',
  config      jsonb NOT NULL DEFAULT '{}'::jsonb,
  tools       jsonb NOT NULL DEFAULT '[]'::jsonb,
  status      text NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agents are readable by authenticated users"
  ON public.agents FOR SELECT TO authenticated USING (true);

CREATE TRIGGER agents_set_updated_at
  BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Seed five agents
INSERT INTO public.agents (key, name, role, provider, external_id, modality, kind, tools) VALUES
  ('aria_main',        'Aria',   'main',       'elevenlabs', NULL,                                 ARRAY['voice'],        'realtime', '[]'::jsonb),
  ('aria_onboarding',  'Aria',   'onboarding', 'elevenlabs', 'agent_5501knt4paf2ef0v8ya6r48yy6n0', ARRAY['voice'],        'realtime', '["submit_onboarding_setup"]'::jsonb),
  ('aria_support',     'Aria',   'support',    'elevenlabs', NULL,                                 ARRAY['voice'],        'realtime', '[]'::jsonb),
  ('archie_analytics', 'Archie', 'analytics',  'lovable_ai', NULL,                                 ARRAY['text'],         'chat',     '[]'::jsonb),
  ('anna_feedback',    'Anna',   'feedback',   'lovable_ai', NULL,                                 ARRAY['text'],         'chat',     '[]'::jsonb);

-- ============================================================
-- A3. User roles
-- ============================================================
CREATE TYPE public.app_role AS ENUM ('org_admin', 'user');

CREATE TABLE public.user_roles (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role       public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- SECURITY DEFINER helper (avoids recursive RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
