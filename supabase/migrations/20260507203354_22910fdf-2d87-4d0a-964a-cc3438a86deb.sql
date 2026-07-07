ALTER TABLE public.user_profiles DROP CONSTRAINT IF EXISTS user_profiles_reminder_frequency_check;
ALTER TABLE public.user_profiles DROP COLUMN IF EXISTS reminder_frequency;