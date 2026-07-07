-- 1. Delete four legacy onboarding questions entirely
WITH legacy AS (
  SELECT id FROM public.question_definitions
   WHERE key IN ('onb_hydration_support_enabled','onb_hydration_frequency','onb_nutrition_support_enabled','onb_activity_support_enabled')
)
DELETE FROM public.question_set_items WHERE question_id IN (SELECT id FROM legacy);

DELETE FROM public.question_options
 WHERE question_id IN (
   SELECT id FROM public.question_definitions
    WHERE key IN ('onb_hydration_support_enabled','onb_hydration_frequency','onb_nutrition_support_enabled','onb_activity_support_enabled')
 );

DELETE FROM public.question_definitions
 WHERE key IN ('onb_hydration_support_enabled','onb_hydration_frequency','onb_nutrition_support_enabled','onb_activity_support_enabled');

-- 2. Rename nudge_rules -> notification_rules
ALTER TABLE public.nudge_rules RENAME TO notification_rules;
ALTER TRIGGER trg_nudge_rules_updated_at ON public.notification_rules RENAME TO trg_notification_rules_updated_at;
ALTER POLICY "Authenticated can read nudge rules" ON public.notification_rules RENAME TO "Authenticated can read notification rules";

-- 3. Rename nudge_log -> notification_log
ALTER TABLE public.nudge_log RENAME TO notification_log;
ALTER INDEX nudge_log_dedup_idx RENAME TO notification_log_dedup_idx;
ALTER INDEX nudge_log_user_date_idx RENAME TO notification_log_user_date_idx;
ALTER POLICY "Users read own nudge log" ON public.notification_log RENAME TO "Users read own notification log";

-- 4. Archive any existing in-app Support routines (in-app now lives under Smart Notifications)
UPDATE public.agent_routines
   SET status = 'archived', updated_at = now()
 WHERE agent_key = 'support_agent'
   AND channel = 'in_app'
   AND status = 'active';

-- 5. Swap the cron job over to the new endpoint name
DO $$
BEGIN
  PERFORM cron.unschedule('nudge-planner-every-5min');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('notification-planner-every-5min');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'notification-planner-every-5min',
  '*/5 * * * *',
  format(
    $job$
    SELECT net.http_post(
      url := 'https://aqgrxeijbbpicjtylzfr.supabase.co/functions/v1/notification-planner',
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