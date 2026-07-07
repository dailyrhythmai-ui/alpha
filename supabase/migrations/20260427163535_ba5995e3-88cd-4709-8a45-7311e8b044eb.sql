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
    url := 'https://project--e5dfe048-2c0a-476a-8d8e-0180e6288c41-dev.lovable.app/api/public/hooks/dispatch-support-reminders',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
