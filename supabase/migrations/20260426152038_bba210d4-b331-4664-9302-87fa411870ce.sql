-- 1. Schema additions to support_routines
ALTER TABLE public.support_routines
  ALTER COLUMN support_prompt DROP NOT NULL;

ALTER TABLE public.support_routines
  ADD COLUMN IF NOT EXISTS support_focus text,
  ADD COLUMN IF NOT EXISTS next_run_at timestamptz;

-- 2. Backfill from user_routines into support_routines
INSERT INTO public.support_routines
  (organisation_id, user_id, agent_key, routine_key, support_type,
   support_prompt, channel, scheduled_time, status, support_focus, metadata)
SELECT
  ur.organisation_id,
  ur.user_id,
  COALESCE(ur.agent_key, 'support_agent'),
  ur.routine_key,
  'general',
  NULL,
  COALESCE(ur.channel, 'in_app'),
  ur.scheduled_time,
  CASE WHEN ur.enabled THEN 'active' ELSE 'inactive' END,
  ur.support_focus,
  COALESCE(ur.metadata, '{}'::jsonb)
FROM public.user_routines ur;

-- 3. Drop the old user_routines table completely
DROP TABLE public.user_routines;