
-- =====================================================================
-- Notification system foundation
-- =====================================================================

-- 1. device_tokens
CREATE TABLE public.device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organisation_id uuid,
  token text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('expo','apns','fcm','web')),
  platform text NOT NULL CHECK (platform IN ('ios','android','web')),
  app_version text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

CREATE INDEX idx_device_tokens_user_active ON public.device_tokens (user_id) WHERE status = 'active';

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own tokens" ON public.device_tokens
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own tokens" ON public.device_tokens
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own tokens" ON public.device_tokens
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own tokens" ON public.device_tokens
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER tg_device_tokens_updated_at
  BEFORE UPDATE ON public.device_tokens
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 2. notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organisation_id uuid NOT NULL,
  kind text NOT NULL,
  title text,
  body text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_routine_id uuid,
  source_run_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications (user_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users update own notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id())
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

-- 3. notification_deliveries
CREATE TABLE public.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  organisation_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app','push','sms','whatsapp','voice')),
  provider text,
  provider_message_id text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','failed','skipped','terminal')),
  error text,
  attempt integer NOT NULL DEFAULT 0,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  next_retry_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_deliveries_user ON public.notification_deliveries (user_id, created_at DESC);
CREATE INDEX idx_deliveries_retry ON public.notification_deliveries (status, next_retry_at) WHERE status = 'failed';

ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own deliveries" ON public.notification_deliveries
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE TRIGGER tg_deliveries_updated_at
  BEFORE UPDATE ON public.notification_deliveries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 4. notification_preferences
CREATE TABLE public.notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organisation_id uuid,
  channel text NOT NULL CHECK (channel IN ('in_app','push','sms','whatsapp','voice')),
  enabled boolean NOT NULL DEFAULT true,
  quiet_hours_start time,
  quiet_hours_end time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, channel)
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own prefs" ON public.notification_preferences
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own prefs" ON public.notification_preferences
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own prefs" ON public.notification_preferences
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER tg_prefs_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 5. Seed default prefs for new users
CREATE OR REPLACE FUNCTION public.tg_seed_notification_prefs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notification_preferences (user_id, channel, enabled)
  VALUES
    (NEW.id, 'in_app',   true),
    (NEW.id, 'push',     true),
    (NEW.id, 'sms',      true),
    (NEW.id, 'whatsapp', true),
    (NEW.id, 'voice',    true)
  ON CONFLICT (user_id, channel) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER tg_seed_notification_prefs_on_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.tg_seed_notification_prefs();

-- Backfill existing users
INSERT INTO public.notification_preferences (user_id, channel, enabled)
SELECT u.id, c.channel, true
FROM auth.users u
CROSS JOIN (VALUES ('in_app'),('push'),('sms'),('whatsapp'),('voice')) AS c(channel)
ON CONFLICT (user_id, channel) DO NOTHING;
