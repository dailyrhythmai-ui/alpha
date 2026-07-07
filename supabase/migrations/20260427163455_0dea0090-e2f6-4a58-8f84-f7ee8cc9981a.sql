-- Replace the support reminder cron jobs with a single, properly authenticated job
-- pointing at the stable preview URL (the project is not published) and including
-- the x-cron-secret header that the hook handler requires.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dispatch-support-reminders-every-minute') THEN
    PERFORM cron.unschedule('dispatch-support-reminders-every-minute');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dispatch-support-reminders') THEN
    PERFORM cron.unschedule('dispatch-support-reminders');
  END IF;
END $$;

SELECT cron.schedule(
  'dispatch-support-reminders-every-minute',
  '* * * * *',
  format(
    $job$
    SELECT net.http_post(
      url := 'https://project--e5dfe048-2c0a-476a-8d8e-0180e6288c41-dev.lovable.app/api/public/hooks/dispatch-support-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', %L
      ),
      body := '{}'::jsonb
    );
    $job$,
    current_setting('app.cron_secret', true)
  )
);
