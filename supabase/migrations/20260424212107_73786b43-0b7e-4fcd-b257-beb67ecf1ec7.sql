
-- =========================================================
-- PHASE 1: ORGANISATIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organisations are readable by authenticated users" ON public.organisations;
CREATE POLICY "Organisations are readable by authenticated users"
  ON public.organisations FOR SELECT TO authenticated USING (true);

DROP TRIGGER IF EXISTS trg_organisations_updated_at ON public.organisations;
CREATE TRIGGER trg_organisations_updated_at
  BEFORE UPDATE ON public.organisations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Seed default org
INSERT INTO public.organisations (name, slug)
VALUES ('Daily Rhythm', 'daily-rhythm')
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, updated_at = now();

-- Helper
CREATE OR REPLACE FUNCTION public.current_organisation_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.organisations WHERE slug = 'daily-rhythm' LIMIT 1;
$$;

-- =========================================================
-- PHASE 2: EXTEND QUESTION TABLES
-- =========================================================

-- question_sets
ALTER TABLE public.question_sets
  ADD COLUMN IF NOT EXISTS organisation_id uuid REFERENCES public.organisations(id),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'system_seeded',
  ADD COLUMN IF NOT EXISTS root_id uuid,
  ADD COLUMN IF NOT EXISTS supersedes_id uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.question_sets SET organisation_id = public.current_organisation_id() WHERE organisation_id IS NULL;
UPDATE public.question_sets SET root_id = id WHERE root_id IS NULL;
ALTER TABLE public.question_sets
  ALTER COLUMN organisation_id SET NOT NULL,
  ALTER COLUMN root_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_sets_org ON public.question_sets(organisation_id, status);

-- Unique on (organisation_id, key, version) for upsert
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'question_sets_org_key_version_uniq') THEN
    ALTER TABLE public.question_sets
      ADD CONSTRAINT question_sets_org_key_version_uniq UNIQUE (organisation_id, key, version);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_question_sets_updated_at ON public.question_sets;
CREATE TRIGGER trg_question_sets_updated_at BEFORE UPDATE ON public.question_sets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP POLICY IF EXISTS "Question sets are readable" ON public.question_sets;
CREATE POLICY "Question sets are readable"
  ON public.question_sets FOR SELECT TO authenticated, anon
  USING (organisation_id = public.current_organisation_id() AND status = 'active');

-- question_definitions
ALTER TABLE public.question_definitions
  ADD COLUMN IF NOT EXISTS organisation_id uuid REFERENCES public.organisations(id),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'system_seeded',
  ADD COLUMN IF NOT EXISTS version int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS root_id uuid,
  ADD COLUMN IF NOT EXISTS supersedes_id uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.question_definitions SET organisation_id = public.current_organisation_id() WHERE organisation_id IS NULL;
UPDATE public.question_definitions SET root_id = id WHERE root_id IS NULL;
ALTER TABLE public.question_definitions
  ALTER COLUMN organisation_id SET NOT NULL,
  ALTER COLUMN root_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_definitions_org ON public.question_definitions(organisation_id, status);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'question_definitions_org_key_version_uniq') THEN
    ALTER TABLE public.question_definitions
      ADD CONSTRAINT question_definitions_org_key_version_uniq UNIQUE (organisation_id, key, version);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_question_definitions_updated_at ON public.question_definitions;
CREATE TRIGGER trg_question_definitions_updated_at BEFORE UPDATE ON public.question_definitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP POLICY IF EXISTS "Question definitions are readable" ON public.question_definitions;
CREATE POLICY "Question definitions are readable"
  ON public.question_definitions FOR SELECT TO authenticated, anon
  USING (organisation_id = public.current_organisation_id() AND status = 'active');

-- question_set_items
ALTER TABLE public.question_set_items
  ADD COLUMN IF NOT EXISTS organisation_id uuid REFERENCES public.organisations(id),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'system_seeded',
  ADD COLUMN IF NOT EXISTS root_id uuid,
  ADD COLUMN IF NOT EXISTS supersedes_id uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.question_set_items SET organisation_id = public.current_organisation_id() WHERE organisation_id IS NULL;
UPDATE public.question_set_items SET root_id = id WHERE root_id IS NULL;
ALTER TABLE public.question_set_items
  ALTER COLUMN organisation_id SET NOT NULL,
  ALTER COLUMN root_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_set_items_org ON public.question_set_items(organisation_id, status);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'question_set_items_set_question_uniq') THEN
    ALTER TABLE public.question_set_items
      ADD CONSTRAINT question_set_items_set_question_uniq UNIQUE (question_set_id, question_id);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_question_set_items_updated_at ON public.question_set_items;
CREATE TRIGGER trg_question_set_items_updated_at BEFORE UPDATE ON public.question_set_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP POLICY IF EXISTS "Question set items are readable" ON public.question_set_items;
CREATE POLICY "Question set items are readable"
  ON public.question_set_items FOR SELECT TO authenticated, anon
  USING (organisation_id = public.current_organisation_id() AND status = 'active');

-- question_options
ALTER TABLE public.question_options
  ADD COLUMN IF NOT EXISTS organisation_id uuid REFERENCES public.organisations(id),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'system_seeded',
  ADD COLUMN IF NOT EXISTS root_id uuid,
  ADD COLUMN IF NOT EXISTS supersedes_id uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.question_options SET organisation_id = public.current_organisation_id() WHERE organisation_id IS NULL;
UPDATE public.question_options SET root_id = id WHERE root_id IS NULL;
ALTER TABLE public.question_options
  ALTER COLUMN organisation_id SET NOT NULL,
  ALTER COLUMN root_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_question_options_org ON public.question_options(organisation_id, status);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'question_options_question_value_uniq') THEN
    ALTER TABLE public.question_options
      ADD CONSTRAINT question_options_question_value_uniq UNIQUE (question_id, value);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_question_options_updated_at ON public.question_options;
CREATE TRIGGER trg_question_options_updated_at BEFORE UPDATE ON public.question_options
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP POLICY IF EXISTS "Question options are readable" ON public.question_options;
CREATE POLICY "Question options are readable"
  ON public.question_options FOR SELECT TO authenticated, anon
  USING (organisation_id = public.current_organisation_id() AND status = 'active');

-- =========================================================
-- PHASE 3: progress_logs
-- =========================================================

CREATE TABLE IF NOT EXISTS public.progress_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id),
  user_id uuid NOT NULL,

  question_set_id uuid NOT NULL,
  question_set_key text NOT NULL,
  question_set_version int NOT NULL,
  question_definition_id uuid NOT NULL,
  question_key text NOT NULL,
  question_version int NOT NULL,
  question_prompt_snapshot text NOT NULL,

  log_date date NOT NULL,
  surface_key text NOT NULL DEFAULT 'progress_page',
  section text,
  field text,
  response_type text NOT NULL,
  answer jsonb NOT NULL,

  source text NOT NULL DEFAULT 'manual',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (user_id, question_key, log_date)
);

ALTER TABLE public.progress_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_progress_logs_org_user_date ON public.progress_logs(organisation_id, user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_progress_logs_def_date ON public.progress_logs(question_definition_id, log_date);
CREATE INDEX IF NOT EXISTS idx_progress_logs_user_q_date ON public.progress_logs(user_id, question_key, log_date DESC);

DROP POLICY IF EXISTS "Users can view their own progress logs" ON public.progress_logs;
CREATE POLICY "Users can view their own progress logs"
  ON public.progress_logs FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

DROP POLICY IF EXISTS "Users can create their own progress logs" ON public.progress_logs;
CREATE POLICY "Users can create their own progress logs"
  ON public.progress_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

DROP POLICY IF EXISTS "Users can update their own progress logs" ON public.progress_logs;
CREATE POLICY "Users can update their own progress logs"
  ON public.progress_logs FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

DROP POLICY IF EXISTS "Users can delete their own progress logs" ON public.progress_logs;
CREATE POLICY "Users can delete their own progress logs"
  ON public.progress_logs FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

DROP TRIGGER IF EXISTS trg_progress_logs_updated_at ON public.progress_logs;
CREATE TRIGGER trg_progress_logs_updated_at BEFORE UPDATE ON public.progress_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =========================================================
-- PHASE 4: SEED progress_log_v1
-- =========================================================

DO $$
DECLARE
  v_org uuid := public.current_organisation_id();
  v_set uuid;
  v_def uuid;
BEGIN
  -- 4a. question set
  INSERT INTO public.question_sets (organisation_id, key, version, name, description, metadata, status, source_type, root_id)
  VALUES (v_org, 'progress_log_v1', 1, 'Progress Log v1', 'Daily Progress check-in questions', '{}'::jsonb, 'active', 'system_seeded', gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    metadata = EXCLUDED.metadata,
    status = EXCLUDED.status,
    updated_at = now()
  RETURNING id INTO v_set;

  -- ensure root_id self-references for new rows
  UPDATE public.question_sets SET root_id = id WHERE id = v_set AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;

  -- Helper macro via inline inserts; one INSERT per question definition + set item
  -- Pattern repeated for each of 28 questions.

  -- 1. Wake Up: prg_wake_up_actual (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_wake_up_actual', 'What time did you actually wake up?', 'time',
    jsonb_build_object('section','Wake Up'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','wake_up_actual'),
    1, 'active', 'system_seeded', gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET
    prompt = EXCLUDED.prompt, response_type = EXCLUDED.response_type,
    metadata = EXCLUDED.metadata, output_mapping = EXCLUDED.output_mapping,
    status = EXCLUDED.status, updated_at = now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 0, false, NULL, 'active', 'system_seeded', gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index = EXCLUDED.order_index, required = EXCLUDED.required, conditional_logic = EXCLUDED.conditional_logic, updated_at = now();

  -- 2. prg_wake_up_status (single_select)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_wake_up_status', 'How did waking up feel?', 'single_select',
    jsonb_build_object('section','Wake Up'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','wake_up_status'),
    1, 'active', 'system_seeded', gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 1, false, NULL, 'active', 'system_seeded', gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Felt refreshed',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Bit groggy',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Rough start',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 3. prg_daily_brief_useful (boolean)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_daily_brief_useful', 'Was the daily brief useful?', 'boolean',
    jsonb_build_object('section','Wake Up'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','daily_brief_useful'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 2, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 4. prg_working_today (boolean) - gate for Work section
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_working_today', 'Are you working today?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','working_today'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 3, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 5-15: Work questions (gated)
  -- 5. prg_working_from_home
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_working_from_home', 'Working from home today?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','working_from_home'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 4, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 6. prg_work_style_default
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_work_style_default', 'How are you working today?', 'single_select',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','work_style_default'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 5, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'office','Office',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'standing','Standing',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'labour','Labour',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 7. prg_commute_on_time (boolean)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_commute_on_time', 'Did you leave for work on time?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','commute_on_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 6, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 8. prg_departure_time (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_departure_time', 'What time did you leave?', 'time',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','departure_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 7, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 9. prg_arrived_work_on_time
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_arrived_work_on_time', 'Arrived at work on time?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','arrived_work_on_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 8, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 10. prg_work_start_actual (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_work_start_actual', 'What time did you actually start work?', 'time',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','work_start_actual'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 9, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 11. prg_left_work_on_time
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_left_work_on_time', 'Left work on time?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','left_work_on_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 10, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 12. prg_left_work_time (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_left_work_time', 'What time did you leave work?', 'time',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','left_work_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 11, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 13. prg_got_home_on_time
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_got_home_on_time', 'Got home on time?', 'boolean',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','got_home_on_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 12, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 14. prg_home_arrival_time (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_home_arrival_time', 'What time did you arrive home?', 'time',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','home_arrival_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 13, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 15. prg_commute_status (single_select)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_commute_status', 'How was the commute?', 'single_select',
    jsonb_build_object('section','Work'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','commute_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 14, false, jsonb_build_object('show_if', jsonb_build_object('prg_working_today', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Smooth journey',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Average',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Stressful',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 16. prg_outdoor_feeling (single_select, 6 options)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_outdoor_feeling', 'How did it feel outdoors?', 'single_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','outdoor_feeling'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 15, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'cold','Cold',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'slightly_cold','Slightly cold',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'perfect','Perfect',2,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'slightly_warm','Slightly warm',3,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'hot','Hot',4,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'didnt_go','Didn''t go outside',5,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 17. prg_hydration_status
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_hydration_status', 'How was your hydration?', 'single_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','hydration_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 16, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Drank plenty',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Could''ve had more',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Barely any',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 18. prg_nutrition_status
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_nutrition_status', 'How was your nutrition?', 'single_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','nutrition_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 17, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Healthy eating',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Not great',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Poorly',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 19. prg_activity_status
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_activity_status', 'How active were you?', 'single_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','activity_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 18, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Normal activity',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Less active',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','No activity',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 20. prg_extra_activity (boolean) - gate
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_extra_activity', 'Any extra activity today?', 'boolean',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','extra_activity'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 19, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 21. prg_extra_activity_detail (text)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_extra_activity_detail', 'Tell us about it', 'text',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','extra_activity_detail'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 20, false, jsonb_build_object('show_if', jsonb_build_object('prg_extra_activity', true)), 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 22. prg_mood_status
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_mood_status', 'How''s your mood?', 'single_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','mood_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 21, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Feeling great',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Alright',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Struggling',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 23. prg_mood_tags (multi_select, 15 options)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_mood_tags', 'Tag your mood', 'multi_select',
    jsonb_build_object('section','Wellness'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','mood_tags'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 22, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'happy','Happy',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'calm','Calm',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'energised','Energised',2,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'grateful','Grateful',3,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'motivated','Motivated',4,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'stressed','Stressed',5,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'anxious','Anxious',6,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'tired','Tired',7,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'sad','Sad',8,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'frustrated','Frustrated',9,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'overwhelmed','Overwhelmed',10,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'lonely','Lonely',11,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'content','Content',12,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'restless','Restless',13,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'neutral','Neutral',14,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 24. prg_wind_down_on_time
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_wind_down_on_time', 'Wound down on time?', 'boolean',
    jsonb_build_object('section','Wind Down'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','wind_down_on_time'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 23, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 25. prg_wind_down_actual (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_wind_down_actual', 'What time did you actually wind down?', 'time',
    jsonb_build_object('section','Wind Down'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','wind_down_actual'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 24, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 26. prg_sleep_status
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_sleep_status', 'How did you sleep?', 'single_select',
    jsonb_build_object('section','Sleep'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','sleep_status'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 25, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();
  INSERT INTO public.question_options (organisation_id, question_id, value, label, order_index, status, source_type, root_id) VALUES
    (v_org, v_def, 'good','Slept well',0,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'okay','Average',1,'active','system_seeded',gen_random_uuid()),
    (v_org, v_def, 'bad','Rough night',2,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_id, value) DO UPDATE SET label=EXCLUDED.label, order_index=EXCLUDED.order_index, updated_at=now();

  -- 27. prg_sleep_actual (time)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_sleep_actual', 'What time did you actually sleep?', 'time',
    jsonb_build_object('section','Sleep'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','sleep_actual'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 26, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

  -- 28. prg_reflection_summary (long_text)
  INSERT INTO public.question_definitions (organisation_id, key, prompt, response_type, metadata, output_mapping, version, status, source_type, root_id)
  VALUES (v_org, 'prg_reflection_summary', 'Anything else to reflect on?', 'long_text',
    jsonb_build_object('section','Reflection'),
    jsonb_build_object('target','progress_logs','surface_key','progress_page','field','reflection_summary'),
    1,'active','system_seeded',gen_random_uuid())
  ON CONFLICT (organisation_id, key, version) DO UPDATE SET prompt=EXCLUDED.prompt, response_type=EXCLUDED.response_type, metadata=EXCLUDED.metadata, output_mapping=EXCLUDED.output_mapping, status=EXCLUDED.status, updated_at=now()
  RETURNING id INTO v_def;
  UPDATE public.question_definitions SET root_id = id WHERE id = v_def AND root_id IS DISTINCT FROM id AND supersedes_id IS NULL;
  INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, conditional_logic, status, source_type, root_id)
  VALUES (v_org, v_set, v_def, 27, false, NULL, 'active','system_seeded',gen_random_uuid())
  ON CONFLICT (question_set_id, question_id) DO UPDATE SET order_index=EXCLUDED.order_index, required=EXCLUDED.required, conditional_logic=EXCLUDED.conditional_logic, updated_at=now();

END $$;
