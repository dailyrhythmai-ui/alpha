-- Switch the active support routine to voice channel so scheduled calls dial out.
UPDATE public.support_routines
SET channel = 'voice', updated_at = now()
WHERE id = 'c169aeb2-2a6a-492a-9d37-ee2188f61392';

-- Ensure pg_cron + pg_net are enabled and a per-minute job exists to trigger
-- the support-reminder dispatch hook within the new 1-minute window.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Drop any existing job with the same name (idempotent re-schedule).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dispatch-support-reminders-every-minute') THEN
    PERFORM cron.unschedule('dispatch-support-reminders-every-minute');
  END IF;
END $$;

SELECT cron.schedule(
  'dispatch-support-reminders-every-minute',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--e5dfe048-2c0a-476a-8d8e-0180e6288c41.lovable.app/api/public/hooks/dispatch-support-reminders',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);