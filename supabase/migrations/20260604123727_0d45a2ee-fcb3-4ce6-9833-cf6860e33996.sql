DROP POLICY IF EXISTS "Authenticated can read notification rules" ON public.notification_rules;

CREATE POLICY "Admins read notification rules"
ON public.notification_rules
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'org_admin'::app_role));