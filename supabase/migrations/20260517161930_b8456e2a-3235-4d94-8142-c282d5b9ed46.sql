-- 1. Pull sensitive tables out of the realtime publication (nothing subscribes today)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'progress_logs',
    'agent_logs',
    'agent_routines',
    'user_preferences',
    'user_profiles',
    'agent_daily_metrics',
    'support_logs',
    'support_routines'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename=t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- 2. Restrict user_subscriptions SELECT policy to authenticated role only
DROP POLICY IF EXISTS "Users view own subscription" ON public.user_subscriptions;
CREATE POLICY "Users view own subscription"
  ON public.user_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);