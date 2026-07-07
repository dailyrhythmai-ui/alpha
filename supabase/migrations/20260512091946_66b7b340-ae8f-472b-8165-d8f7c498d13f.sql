
-- =====================================================================
-- Wellbeing agent + agent-spine extras
-- =====================================================================

-- 1) user_profiles.activity_level (sedentary | light | moderate | active)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS activity_level text;

-- 2) agent_daily_metrics: per-agent per-day computed cache (BMR/TDEE/score…)
CREATE TABLE IF NOT EXISTS public.agent_daily_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  agent_key text NOT NULL,
  log_date date NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  formula_version text NOT NULL DEFAULT 'v1',
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, user_id, agent_key, log_date)
);
ALTER TABLE public.agent_daily_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own agent metrics"
  ON public.agent_daily_metrics FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());
CREATE INDEX IF NOT EXISTS idx_adm_user_agent_date
  ON public.agent_daily_metrics (user_id, agent_key, log_date DESC);
CREATE TRIGGER trg_adm_updated_at
  BEFORE UPDATE ON public.agent_daily_metrics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 3) agent_knowledge_sources: pluggable knowledge per agent
--    kind: 'hardcoded' | 'http' | 'rag'
CREATE TABLE IF NOT EXISTS public.agent_knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  agent_key text NOT NULL,
  source_key text NOT NULL,
  kind text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active',
  refreshed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, agent_key, source_key)
);
ALTER TABLE public.agent_knowledge_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Knowledge sources readable in org"
  ON public.agent_knowledge_sources FOR SELECT TO anon, authenticated
  USING (organisation_id = current_organisation_id() AND status = 'active');
CREATE POLICY "Admins manage knowledge sources"
  ON public.agent_knowledge_sources FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id())
  WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());
CREATE TRIGGER trg_aks_updated_at
  BEFORE UPDATE ON public.agent_knowledge_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 4) Insert wellbeing_agent into agents (global table, not org-scoped)
INSERT INTO public.agents (key, name, role, agent_type, tagline, description, orb_variant, status, is_active)
VALUES (
  'wellbeing_agent',
  'Aria — Wellbeing',
  'wellbeing',
  'wellbeing',
  'Your daily energy, hydration & mood coach',
  'Tracks hydration, calories in/out and mood to give you a daily wellness score. Uses NHS-sourced BMR & calorie targets.',
  'default',
  'active',
  true
)
ON CONFLICT (key) DO NOTHING;

-- 5) Seed wellbeing knowledge source + question_set + items + mappings + analytics_mappings
DO $$
DECLARE
  _org_id uuid;
  _qs_id uuid;
  _qd_water uuid;
  _qd_food uuid;
  _qd_activity uuid;
  _qd_mood uuid;
BEGIN
  SELECT id INTO _org_id FROM public.organisations WHERE status='active' ORDER BY created_at LIMIT 1;
  IF _org_id IS NULL THEN
    RAISE NOTICE 'No active organisation; skipping wellbeing seed';
    RETURN;
  END IF;

  -- Knowledge source: hardcoded NHS guidance
  INSERT INTO public.agent_knowledge_sources (organisation_id, agent_key, source_key, kind, config)
  VALUES (
    _org_id, 'wellbeing_agent', 'nhs_bmr_tdee', 'hardcoded',
    jsonb_build_object(
      'source_name', 'NHS — calorie checker & BMR',
      'source_url',  'https://www.nhs.uk/live-well/eat-well/food-types/calorie-checker/',
      'formula_set', 'mifflin_st_jeor_v1'
    )
  )
  ON CONFLICT (organisation_id, agent_key, source_key) DO NOTHING;

  -- Question definitions
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, root_id, version, status)
  VALUES (_org_id, 'water_glass_logged', 'How many glasses of water (250ml) have you had?', 'number', gen_random_uuid(), 1, 'active')
  ON CONFLICT DO NOTHING;
  SELECT id INTO _qd_water FROM public.question_definitions
    WHERE organisation_id=_org_id AND key='water_glass_logged' AND status='active' LIMIT 1;

  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, root_id, version, status)
  VALUES (_org_id, 'food_kcal_logged', 'How many calories did you eat?', 'number', gen_random_uuid(), 1, 'active')
  ON CONFLICT DO NOTHING;
  SELECT id INTO _qd_food FROM public.question_definitions
    WHERE organisation_id=_org_id AND key='food_kcal_logged' AND status='active' LIMIT 1;

  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, root_id, version, status)
  VALUES (_org_id, 'activity_kcal_logged', 'How many calories did you burn through activity?', 'number', gen_random_uuid(), 1, 'active')
  ON CONFLICT DO NOTHING;
  SELECT id INTO _qd_activity FROM public.question_definitions
    WHERE organisation_id=_org_id AND key='activity_kcal_logged' AND status='active' LIMIT 1;

  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, root_id, version, status)
  VALUES (_org_id, 'mood_today', 'How are you feeling right now?', 'single_choice', gen_random_uuid(), 1, 'active')
  ON CONFLICT DO NOTHING;
  SELECT id INTO _qd_mood FROM public.question_definitions
    WHERE organisation_id=_org_id AND key='mood_today' AND status='active' LIMIT 1;

  -- Mood options
  IF _qd_mood IS NOT NULL THEN
    INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, root_id, status)
    VALUES
      (_org_id, _qd_mood, 'happy',   'Happy',   0, gen_random_uuid(), 'active'),
      (_org_id, _qd_mood, 'neutral', 'Neutral', 1, gen_random_uuid(), 'active'),
      (_org_id, _qd_mood, 'down',    'Down',    2, gen_random_uuid(), 'active')
    ON CONFLICT DO NOTHING;
  END IF;

  -- Question set
  INSERT INTO public.question_sets (organisation_id, key, name, description, surface_key, owner_agent_key, root_id, version, status)
  VALUES (_org_id, 'wellbeing_daily', 'Daily wellbeing log',
          'Hydration, food, activity and mood for the wellness score',
          'wellbeing_page', 'wellbeing_agent', gen_random_uuid(), 1, 'active')
  ON CONFLICT DO NOTHING;
  SELECT id INTO _qs_id FROM public.question_sets
    WHERE organisation_id=_org_id AND key='wellbeing_daily' AND status='active' LIMIT 1;

  IF _qs_id IS NOT NULL THEN
    INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, root_id, status)
    VALUES
      (_org_id, _qs_id, _qd_water,    0, false, gen_random_uuid(), 'active'),
      (_org_id, _qs_id, _qd_food,     1, false, gen_random_uuid(), 'active'),
      (_org_id, _qs_id, _qd_activity, 2, false, gen_random_uuid(), 'active'),
      (_org_id, _qs_id, _qd_mood,     3, false, gen_random_uuid(), 'active')
    ON CONFLICT DO NOTHING;
  END IF;

  -- support_question_mappings: route wellbeing tools → progress_logs
  INSERT INTO public.support_question_mappings
    (organisation_id, agent_key, source_question_set_key, source_question_key,
     target_table, target_question_set_key, target_question_key, analytics_canonical_key, status)
  VALUES
    (_org_id, 'wellbeing_agent', 'wellbeing_daily', 'water_glass_logged',
     'progress_logs', 'wellbeing_daily', 'water_glass_logged', 'wellbeing.hydration_glasses', 'active'),
    (_org_id, 'wellbeing_agent', 'wellbeing_daily', 'food_kcal_logged',
     'progress_logs', 'wellbeing_daily', 'food_kcal_logged',  'wellbeing.kcal_in', 'active'),
    (_org_id, 'wellbeing_agent', 'wellbeing_daily', 'activity_kcal_logged',
     'progress_logs', 'wellbeing_daily', 'activity_kcal_logged', 'wellbeing.kcal_out', 'active'),
    (_org_id, 'wellbeing_agent', 'wellbeing_daily', 'mood_today',
     'progress_logs', 'wellbeing_daily', 'mood_today', 'wellbeing.mood', 'active')
  ON CONFLICT DO NOTHING;

  -- analytics_mappings so Archie auto-trends these
  INSERT INTO public.analytics_mappings
    (organisation_id, source_domain, source_table, agent_key,
     question_set_key, question_key, analytics_key, analytics_label, canonical_key,
     signal_type, value_type, value_direction, scoring_method, scoring_config, status)
  VALUES
    (_org_id, 'progress', 'progress_logs', 'wellbeing_agent',
     'wellbeing_daily', 'water_glass_logged', 'wellbeing.hydration_glasses', 'Hydration (glasses)', 'wellbeing.hydration_glasses',
     'count_per_day', 'number', 'higher_is_better', 'sum_per_day', '{}'::jsonb, 'active'),
    (_org_id, 'progress', 'progress_logs', 'wellbeing_agent',
     'wellbeing_daily', 'food_kcal_logged', 'wellbeing.kcal_in', 'Calories in', 'wellbeing.kcal_in',
     'sum_per_day', 'number', 'neutral', 'sum_per_day', '{}'::jsonb, 'active'),
    (_org_id, 'progress', 'progress_logs', 'wellbeing_agent',
     'wellbeing_daily', 'activity_kcal_logged', 'wellbeing.kcal_out', 'Calories burned (activity)', 'wellbeing.kcal_out',
     'sum_per_day', 'number', 'higher_is_better', 'sum_per_day', '{}'::jsonb, 'active'),
    (_org_id, 'progress', 'progress_logs', 'wellbeing_agent',
     'wellbeing_daily', 'mood_today', 'wellbeing.mood', 'Mood', 'wellbeing.mood',
     'category_per_day', 'category', 'neutral', 'last_per_day', '{}'::jsonb, 'active')
  ON CONFLICT DO NOTHING;

END $$;
