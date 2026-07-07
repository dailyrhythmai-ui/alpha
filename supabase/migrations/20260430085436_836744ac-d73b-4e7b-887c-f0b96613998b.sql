-- Install the recurring scheduler that calls routine-trigger every minute.
-- TODO(security): migrate from Authorization: Bearer <anon-key> to
-- `x-cron-secret: <CRON_SECRET>` constant-time check inside routine-trigger.
-- Keeping the older bearer-anon pattern for now to match the working remix.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE jobname text;
BEGIN
  FOR jobname IN
    SELECT j.jobname FROM cron.job j
    WHERE j.jobname IN (
      'invoke-support-dispatch',
      'invoke-dispatch-support-reminders',
      'dispatch-support-reminders-every-minute',
      'routine-trigger-every-minute'
    )
  LOOP
    PERFORM cron.unschedule(jobname);
  END LOOP;
END $$;

SELECT cron.schedule(
  'routine-trigger-every-minute',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://aqgrxeijbbpicjtylzfr.supabase.co/functions/v1/routine-trigger',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxZ3J4ZWlqYmJwaWNqdHlsemZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0OTg1MTYsImV4cCI6MjA5MzA3NDUxNn0.ZQwKDhef3MkK6lVbaW8YwpoNtZJ0kikg9xK0qLJZxas"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $cron$
);