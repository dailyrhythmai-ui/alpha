-- 1. Harden has_role: prevent cross-user role inspection
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND _user_id = auth.uid()
  );
$$;

-- 2. Restrict question_sets / items / options to authenticated only
DROP POLICY IF EXISTS "Question sets are readable" ON public.question_sets;
CREATE POLICY "Question sets are readable"
  ON public.question_sets FOR SELECT TO authenticated
  USING ((organisation_id = current_organisation_id()) AND (status = 'active'::text));

DROP POLICY IF EXISTS "Question set items are readable" ON public.question_set_items;
CREATE POLICY "Question set items are readable"
  ON public.question_set_items FOR SELECT TO authenticated
  USING ((organisation_id = current_organisation_id()) AND (status = 'active'::text));

DROP POLICY IF EXISTS "Question options are readable" ON public.question_options;
CREATE POLICY "Question options are readable"
  ON public.question_options FOR SELECT TO authenticated
  USING ((organisation_id = current_organisation_id()) AND (status = 'active'::text));

REVOKE SELECT ON public.question_sets FROM anon;
REVOKE SELECT ON public.question_set_items FROM anon;
REVOKE SELECT ON public.question_options FROM anon;

-- 3. Explicit deny INSERT/DELETE on analytics_insights for authenticated
CREATE POLICY "Deny insert on analytics_insights"
  ON public.analytics_insights FOR INSERT TO authenticated
  WITH CHECK (false);

CREATE POLICY "Deny delete on analytics_insights"
  ON public.analytics_insights FOR DELETE TO authenticated
  USING (false);