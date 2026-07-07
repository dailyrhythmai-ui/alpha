CREATE TABLE IF NOT EXISTS public.user_organisation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, organisation_id)
);

GRANT SELECT ON public.user_organisation_members TO authenticated;
GRANT ALL ON public.user_organisation_members TO service_role;

ALTER TABLE public.user_organisation_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own memberships" ON public.user_organisation_members;
CREATE POLICY "Users read own memberships"
  ON public.user_organisation_members
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

INSERT INTO public.user_organisation_members (user_id, organisation_id)
SELECT u.id, o.id
  FROM auth.users u
  CROSS JOIN public.organisations o
 WHERE o.status = 'active'
ON CONFLICT (user_id, organisation_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.tg_attach_default_organisation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _org_id uuid;
BEGIN
  SELECT id INTO _org_id
    FROM public.organisations
   WHERE status = 'active'
   ORDER BY created_at ASC
   LIMIT 1;

  IF _org_id IS NOT NULL THEN
    INSERT INTO public.user_organisation_members (user_id, organisation_id)
    VALUES (NEW.id, _org_id)
    ON CONFLICT (user_id, organisation_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tg_attach_default_organisation_on_signup ON auth.users;
CREATE TRIGGER tg_attach_default_organisation_on_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.tg_attach_default_organisation();

CREATE OR REPLACE FUNCTION public.current_organisation_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id
    FROM public.organisations o
    JOIN public.user_organisation_members m
      ON m.organisation_id = o.id
   WHERE m.user_id = auth.uid()
     AND o.status = 'active'
   ORDER BY m.created_at ASC
   LIMIT 1;
$$;