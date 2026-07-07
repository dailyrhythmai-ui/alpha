-- =========================================================
-- 1. analytics_mappings
-- =========================================================
CREATE TABLE public.analytics_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,

  question_set_key text NOT NULL,
  question_key text NOT NULL,
  field text,

  analytics_key text NOT NULL,
  analytics_label text NOT NULL,
  canonical_key text NOT NULL,

  signal_type text NOT NULL,
  value_type text NOT NULL,
  value_direction text,

  scoring_method text NOT NULL,
  scoring_config jsonb NOT NULL DEFAULT '{}'::jsonb,

  include_in_trends boolean NOT NULL DEFAULT true,
  include_in_relationships boolean NOT NULL DEFAULT true,
  include_in_insights boolean NOT NULL DEFAULT true,

  mapping_version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'active',
  source_type text NOT NULL DEFAULT 'system_seeded',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_mappings_lookup
  ON public.analytics_mappings (organisation_id, question_set_key, question_key, status);
CREATE INDEX idx_mappings_analytics_key
  ON public.analytics_mappings (organisation_id, analytics_key, status);

ALTER TABLE public.analytics_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mappings are readable"
  ON public.analytics_mappings FOR SELECT TO anon, authenticated
  USING (organisation_id = public.current_organisation_id() AND status = 'active');

CREATE POLICY "Admins can insert mappings"
  ON public.analytics_mappings FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = public.current_organisation_id());

CREATE POLICY "Admins can update mappings"
  ON public.analytics_mappings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = public.current_organisation_id())
  WITH CHECK (public.has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = public.current_organisation_id());

CREATE POLICY "Admins can delete mappings"
  ON public.analytics_mappings FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = public.current_organisation_id());

CREATE TRIGGER trg_analytics_mappings_updated_at
  BEFORE UPDATE ON public.analytics_mappings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =========================================================
-- 2. analytics_observations
-- =========================================================
CREATE TABLE public.analytics_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,

  progress_log_id uuid NOT NULL,
  analytics_mapping_id uuid NOT NULL,

  log_date date NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  day_part text,

  question_set_key text NOT NULL,
  question_key text NOT NULL,
  field text,

  analytics_key text NOT NULL,
  analytics_label text NOT NULL,
  canonical_key text NOT NULL,

  signal_type text NOT NULL,
  value_type text NOT NULL,

  raw_value jsonb,

  numeric_value numeric,
  normalized_value numeric,
  boolean_value boolean,
  category_value text,
  tag_values text[],
  text_value text,
  time_value time,
  date_value date,
  duration_seconds integer,

  classification_key text,
  classification_label text,
  classification_rank integer,

  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,

  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (organisation_id, user_id, progress_log_id, analytics_mapping_id)
);

CREATE INDEX idx_observations_user_key_date
  ON public.analytics_observations (organisation_id, user_id, analytics_key, log_date DESC);
CREATE INDEX idx_observations_user_canonical_date
  ON public.analytics_observations (organisation_id, user_id, canonical_key, log_date DESC);
CREATE INDEX idx_observations_user_date
  ON public.analytics_observations (organisation_id, user_id, log_date DESC);
CREATE INDEX idx_observations_progress_log
  ON public.analytics_observations (progress_log_id);

ALTER TABLE public.analytics_observations ENABLE ROW LEVEL SECURITY;

-- Users: SELECT own only. Writes are service-role only (no INSERT/UPDATE/DELETE policies for authenticated).
CREATE POLICY "Users can view their own observations"
  ON public.analytics_observations FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

-- =========================================================
-- 3. analytics_results (generic)
-- =========================================================
CREATE TABLE public.analytics_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,

  result_type text NOT NULL,
  result_key text NOT NULL,
  result_label text,

  analytics_key text NOT NULL,
  canonical_key text NOT NULL,
  signal_type text NOT NULL,

  related_analytics_key text,
  related_canonical_key text,
  related_signal_type text,

  window_type text NOT NULL,
  window_start date NOT NULL,
  window_end date NOT NULL,
  day_part text,

  value_numeric numeric,
  value_text text,
  value_json jsonb NOT NULL DEFAULT '{}'::jsonb,

  classification_key text,
  classification_label text,
  classification_rank integer,

  sample_count integer NOT NULL DEFAULT 0,
  strength numeric,
  confidence numeric,
  direction text,
  severity text,

  source_observation_ids uuid[] NOT NULL DEFAULT '{}',
  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,

  status text NOT NULL DEFAULT 'active',
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Unique with NULL-safe day_part
CREATE UNIQUE INDEX analytics_results_unique_window
  ON public.analytics_results (
    organisation_id, user_id, result_type, result_key,
    window_type, window_start, window_end,
    COALESCE(day_part, '')
  );

CREATE INDEX idx_results_user_type_key_window
  ON public.analytics_results (organisation_id, user_id, result_type, analytics_key, window_end DESC);
CREATE INDEX idx_results_user_type_canonical_window
  ON public.analytics_results (organisation_id, user_id, result_type, canonical_key, window_end DESC);
CREATE INDEX idx_results_user_type_related_window
  ON public.analytics_results (organisation_id, user_id, result_type, related_analytics_key, window_end DESC);
CREATE INDEX idx_results_user_window
  ON public.analytics_results (organisation_id, user_id, window_type, window_end DESC);

ALTER TABLE public.analytics_results ENABLE ROW LEVEL SECURITY;

-- Users: SELECT own only. Writes are service-role only.
CREATE POLICY "Users can view their own results"
  ON public.analytics_results FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

-- =========================================================
-- 4. analytics_insights
-- =========================================================
CREATE TABLE public.analytics_insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,

  insight_type text NOT NULL,
  title text NOT NULL,
  body text,
  summary text,

  severity text NOT NULL DEFAULT 'neutral',
  priority_score numeric,

  window_start date,
  window_end date,
  day_part text,

  source_result_ids uuid[] NOT NULL DEFAULT '{}',
  source_observation_ids uuid[] NOT NULL DEFAULT '{}',

  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,

  generated_by text NOT NULL DEFAULT 'deterministic',
  status text NOT NULL DEFAULT 'active',

  read_at timestamptz,
  dismissed_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_insights_user_type_date
  ON public.analytics_insights (organisation_id, user_id, insight_type, created_at DESC);
CREATE INDEX idx_insights_user_unread
  ON public.analytics_insights (organisation_id, user_id) WHERE read_at IS NULL;

ALTER TABLE public.analytics_insights ENABLE ROW LEVEL SECURITY;

-- Users: SELECT own only.
CREATE POLICY "Users can view their own insights"
  ON public.analytics_insights FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

-- Users may UPDATE their own insights (intended for marking read / dismissed / status).
-- Title/body/source content is only ever changed by the backend (service role).
CREATE POLICY "Users can update their own insights"
  ON public.analytics_insights FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

CREATE TRIGGER trg_analytics_insights_updated_at
  BEFORE UPDATE ON public.analytics_insights
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =========================================================
-- 5. Views over analytics_results (security_invoker so RLS applies to caller)
-- =========================================================
CREATE VIEW public.analytics_trends WITH (security_invoker = true) AS
  SELECT * FROM public.analytics_results WHERE result_type = 'trend';

CREATE VIEW public.analytics_relationships WITH (security_invoker = true) AS
  SELECT * FROM public.analytics_results WHERE result_type = 'relationship';

CREATE VIEW public.analytics_classifications WITH (security_invoker = true) AS
  SELECT * FROM public.analytics_results WHERE result_type = 'classification';

CREATE VIEW public.analytics_frequencies WITH (security_invoker = true) AS
  SELECT * FROM public.analytics_results WHERE result_type = 'frequency';