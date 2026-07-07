-- Create user_routines table for scheduled outbound agent interactions
CREATE TABLE public.user_routines (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  routine_key text NOT NULL,
  agent_key text,
  enabled boolean NOT NULL DEFAULT true,
  scheduled_time time,
  channel text NOT NULL DEFAULT 'in_app',
  support_focus text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, routine_key)
);

ALTER TABLE public.user_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own routines"
  ON public.user_routines FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own routines"
  ON public.user_routines FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own routines"
  ON public.user_routines FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own routines"
  ON public.user_routines FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER update_user_routines_updated_at
  BEFORE UPDATE ON public.user_routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX idx_user_routines_user_id ON public.user_routines(user_id);

-- Backfill daily_checkin routines from existing user_preferences
INSERT INTO public.user_routines (user_id, routine_key, agent_key, enabled, scheduled_time, channel, support_focus)
SELECT
  user_id,
  'daily_checkin' AS routine_key,
  'main_agent' AS agent_key,
  COALESCE(
    (SELECT (answer #>> '{}')::boolean FROM public.user_preferences p2
     WHERE p2.user_id = p.user_id AND p2.routine_key = 'daily_checkin' AND p2.output_field = 'enabled' LIMIT 1),
    true
  ) AS enabled,
  (SELECT NULLIF(answer #>> '{}', '')::time FROM public.user_preferences p2
   WHERE p2.user_id = p.user_id AND p2.routine_key = 'daily_checkin' AND p2.output_field = 'scheduled_time' LIMIT 1) AS scheduled_time,
  COALESCE(
    (SELECT NULLIF(answer #>> '{}', '') FROM public.user_preferences p2
     WHERE p2.user_id = p.user_id AND p2.routine_key = 'daily_checkin' AND p2.output_field = 'channel' LIMIT 1),
    'in_app'
  ) AS channel,
  (SELECT NULLIF(answer #>> '{}', '') FROM public.user_preferences p2
   WHERE p2.user_id = p.user_id AND p2.routine_key = 'daily_checkin' AND p2.output_field = 'support_focus' LIMIT 1) AS support_focus
FROM public.user_preferences p
WHERE p.routine_key = 'daily_checkin'
GROUP BY p.user_id
ON CONFLICT (user_id, routine_key) DO NOTHING;

-- Remove migrated routine rows from user_preferences
DELETE FROM public.user_preferences WHERE routine_key IS NOT NULL;