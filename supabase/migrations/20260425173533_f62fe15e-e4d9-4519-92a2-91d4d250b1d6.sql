CREATE TABLE public.feature_surfaces (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organisation_id UUID NOT NULL,
  surface_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, surface_key)
);

ALTER TABLE public.feature_surfaces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Surfaces readable in org"
ON public.feature_surfaces
FOR SELECT
TO authenticated
USING (organisation_id = current_organisation_id());

CREATE POLICY "Admins insert surfaces"
ON public.feature_surfaces
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins update surfaces"
ON public.feature_surfaces
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id())
WITH CHECK (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE POLICY "Admins delete surfaces"
ON public.feature_surfaces
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'org_admin'::app_role) AND organisation_id = current_organisation_id());

CREATE TRIGGER feature_surfaces_set_updated_at
BEFORE UPDATE ON public.feature_surfaces
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at();

INSERT INTO public.feature_surfaces (organisation_id, surface_key, status)
SELECT id, 'analytics_page', 'active' FROM public.organisations WHERE status = 'active'
ON CONFLICT (organisation_id, surface_key) DO NOTHING;

INSERT INTO public.feature_surfaces (organisation_id, surface_key, status)
SELECT id, 'feedback_page', 'active' FROM public.organisations WHERE status = 'active'
ON CONFLICT (organisation_id, surface_key) DO NOTHING;