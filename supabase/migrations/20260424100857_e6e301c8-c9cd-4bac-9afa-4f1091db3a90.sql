-- Rename RLS policies on platform-level tables to drop product-specific name "Daily Rhythm"
ALTER POLICY "Users can create their own Daily Rhythm audit events" ON public.audit_log RENAME TO "Users can create their own audit events";
ALTER POLICY "Users can view their own Daily Rhythm audit events" ON public.audit_log RENAME TO "Users can view their own audit events";

ALTER POLICY "Users can create their own Daily Rhythm preferences" ON public.user_preferences RENAME TO "Users can create their own preferences";
ALTER POLICY "Users can update their own Daily Rhythm preferences" ON public.user_preferences RENAME TO "Users can update their own preferences";
ALTER POLICY "Users can view their own Daily Rhythm preferences" ON public.user_preferences RENAME TO "Users can view their own preferences";

ALTER POLICY "Users can create their own Daily Rhythm profile" ON public.user_profiles RENAME TO "Users can create their own profile";
ALTER POLICY "Users can update their own Daily Rhythm profile" ON public.user_profiles RENAME TO "Users can update their own profile";
ALTER POLICY "Users can view their own Daily Rhythm profile" ON public.user_profiles RENAME TO "Users can view their own profile";