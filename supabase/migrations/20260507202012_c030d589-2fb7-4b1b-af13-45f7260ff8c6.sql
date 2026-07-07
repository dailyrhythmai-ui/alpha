ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS reminder_frequency text NOT NULL DEFAULT 'balanced';

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_reminder_frequency_check;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_reminder_frequency_check
  CHECK (reminder_frequency IN ('low','balanced','high'));