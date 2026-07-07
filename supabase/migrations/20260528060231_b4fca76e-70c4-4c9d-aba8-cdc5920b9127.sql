CREATE POLICY "Users can delete their own preferences"
ON public.user_preferences
FOR DELETE
TO authenticated
USING (auth.uid() = user_id AND organisation_id = public.current_organisation_id());

GRANT DELETE ON public.user_preferences TO authenticated;