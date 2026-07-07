DO $$
DECLARE
  _job record;
BEGIN
  FOR _job IN
    SELECT jobname FROM cron.job
    WHERE jobname IN (
      'dispatch-support-reminders',
      'dispatch-support-reminders-every-minute',
      'invoke-support-dispatch',
      'invoke-dispatch-support-reminders',
      'routine-trigger-every-minute'
    )
  LOOP
    PERFORM cron.unschedule(_job.jobname);
  END LOOP;
END $$;

SELECT cron.schedule(
  'routine-trigger-every-minute',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://spkgebmygundnomesstj.supabase.co/functions/v1/routine-trigger',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNwa2dlYm15Z3VuZG5vbWVzc3RqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY5NDk5MTQsImV4cCI6MjA5MjUyNTkxNH0.BwxDHehYhBxPe_9xHBoU-daMSS6i2SYBO0BOI3FAs48"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $cron$
);