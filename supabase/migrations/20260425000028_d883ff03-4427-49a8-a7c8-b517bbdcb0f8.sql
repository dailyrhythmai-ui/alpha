CREATE OR REPLACE FUNCTION public.current_organisation_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.organisations
   WHERE status = 'active'
   ORDER BY created_at ASC
   LIMIT 1;
$$;