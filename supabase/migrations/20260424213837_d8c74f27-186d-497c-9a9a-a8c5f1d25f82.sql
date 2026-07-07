-- 1. Admin write policies on question tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['question_sets','question_definitions','question_set_items','question_options']
  LOOP
    EXECUTE format('CREATE POLICY "Admins can insert %I" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), ''org_admin''::app_role) AND organisation_id = public.current_organisation_id())', t, t);
    EXECUTE format('CREATE POLICY "Admins can update %I" ON public.%I FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), ''org_admin''::app_role) AND organisation_id = public.current_organisation_id()) WITH CHECK (public.has_role(auth.uid(), ''org_admin''::app_role) AND organisation_id = public.current_organisation_id())', t, t);
    EXECUTE format('CREATE POLICY "Admins can delete %I" ON public.%I FOR DELETE TO authenticated USING (public.has_role(auth.uid(), ''org_admin''::app_role) AND organisation_id = public.current_organisation_id())', t, t);
  END LOOP;
END $$;

-- 2. surface_key on question_sets
ALTER TABLE public.question_sets ADD COLUMN surface_key text;
UPDATE public.question_sets SET surface_key = 'onboarding' WHERE key = 'onboarding_core_v1';
UPDATE public.question_sets SET surface_key = 'progress_page' WHERE key = 'progress_log_v1';
UPDATE public.question_sets SET surface_key = 'unassigned' WHERE surface_key IS NULL;
ALTER TABLE public.question_sets ALTER COLUMN surface_key SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_question_sets_org_surface_status ON public.question_sets (organisation_id, surface_key, status);

-- 3. organisation_id on user_preferences and user_routines
ALTER TABLE public.user_preferences ADD COLUMN organisation_id uuid;
ALTER TABLE public.user_routines ADD COLUMN organisation_id uuid;

UPDATE public.user_preferences SET organisation_id = (SELECT id FROM public.organisations WHERE slug = 'daily-rhythm' LIMIT 1) WHERE organisation_id IS NULL;
UPDATE public.user_routines SET organisation_id = (SELECT id FROM public.organisations WHERE slug = 'daily-rhythm' LIMIT 1) WHERE organisation_id IS NULL;

ALTER TABLE public.user_preferences ALTER COLUMN organisation_id SET NOT NULL;
ALTER TABLE public.user_routines ALTER COLUMN organisation_id SET NOT NULL;

-- Update RLS: user_preferences
DROP POLICY IF EXISTS "Users can view their own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Users can create their own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Users can update their own preferences" ON public.user_preferences;

CREATE POLICY "Users can view their own preferences" ON public.user_preferences FOR SELECT TO authenticated USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());
CREATE POLICY "Users can create their own preferences" ON public.user_preferences FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());
CREATE POLICY "Users can update their own preferences" ON public.user_preferences FOR UPDATE TO authenticated USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id()) WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

-- Update RLS: user_routines
DROP POLICY IF EXISTS "Users can view their own routines" ON public.user_routines;
DROP POLICY IF EXISTS "Users can create their own routines" ON public.user_routines;
DROP POLICY IF EXISTS "Users can update their own routines" ON public.user_routines;
DROP POLICY IF EXISTS "Users can delete their own routines" ON public.user_routines;

CREATE POLICY "Users can view their own routines" ON public.user_routines FOR SELECT TO authenticated USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());
CREATE POLICY "Users can create their own routines" ON public.user_routines FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());
CREATE POLICY "Users can update their own routines" ON public.user_routines FOR UPDATE TO authenticated USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id()) WITH CHECK (auth.uid() = user_id AND organisation_id = public.current_organisation_id());
CREATE POLICY "Users can delete their own routines" ON public.user_routines FOR DELETE TO authenticated USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());