
-- ============================================================
-- nudge_rules: registry of contextual nudge rules
-- ============================================================
CREATE TABLE public.nudge_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key text NOT NULL UNIQUE,
  agent_key text NOT NULL,
  -- Local-time window during which the rule may fire (HH:MM, user's timezone)
  window_start time NOT NULL,
  window_end time NOT NULL,
  -- Short default copy used as fallback if the LLM composer fails
  default_title text NOT NULL,
  default_body text NOT NULL,
  -- Cap per (user, rule, day). Almost always 1.
  max_per_day integer NOT NULL DEFAULT 1,
  enabled boolean NOT NULL DEFAULT true,
  -- Free-form description of trigger logic, for admin reference
  trigger_doc text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.nudge_rules TO authenticated;
GRANT ALL ON public.nudge_rules TO service_role;

ALTER TABLE public.nudge_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read nudge rules"
  ON public.nudge_rules FOR SELECT
  TO authenticated
  USING (true);

CREATE TRIGGER trg_nudge_rules_updated_at
  BEFORE UPDATE ON public.nudge_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================
-- nudge_log: every nudge attempted (fired / skipped) per user
-- ============================================================
CREATE TABLE public.nudge_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  rule_key text NOT NULL,
  agent_key text NOT NULL,
  local_date date NOT NULL,
  -- delivered | skipped | failed
  status text NOT NULL,
  skip_reason text,
  -- Resolved copy that actually shipped (or would have)
  title text,
  body text,
  -- Snapshot of facts the composer used (debugging)
  context_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  notification_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One delivered nudge per (user, rule, day)
CREATE UNIQUE INDEX nudge_log_dedup_idx
  ON public.nudge_log (user_id, rule_key, local_date)
  WHERE status = 'delivered';

CREATE INDEX nudge_log_user_date_idx
  ON public.nudge_log (user_id, local_date DESC);

GRANT SELECT ON public.nudge_log TO authenticated;
GRANT ALL ON public.nudge_log TO service_role;

ALTER TABLE public.nudge_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own nudge log"
  ON public.nudge_log FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- Seed: 4 wellbeing + 2 habit rules
-- ============================================================
INSERT INTO public.nudge_rules
  (rule_key, agent_key, window_start, window_end, default_title, default_body, trigger_doc)
VALUES
  ('wb_hydration_morning', 'wellbeing_agent', '10:00', '11:00',
   'A glass of water?',
   'Slow start on hydration today — a glass now sets the day up.',
   'Fires when waterLoggedMl < 25% of waterTargetMl by 10am local.'),
  ('wb_calories_midday', 'wellbeing_agent', '13:00', '14:00',
   'Lunch check-in',
   'You have plenty of calorie headroom left — log lunch when you can.',
   'Fires when foodLoggedKcal < 30% of calorieTargetKcal at midday.'),
  ('wb_activity_afternoon', 'wellbeing_agent', '15:00', '17:00',
   'Time to move',
   'You haven''t logged any activity yet — even a 5-min walk counts.',
   'Fires when activityLoggedKcal = 0 between 3pm and 5pm local.'),
  ('wb_mood_evening', 'wellbeing_agent', '20:00', '21:00',
   'How did today feel?',
   'One quick mood check-in before the day winds down.',
   'Fires when mood = null and the user has any wellbeing activity today.'),
  ('habit_reminder', 'habit_agent', '06:00', '22:00',
   'Habit check-in',
   'Your habit for today — still on track?',
   'Fires within ±15 min of the user''s habit routine scheduled_time if not yet completed.'),
  ('habit_streak_save', 'habit_agent', '21:00', '22:00',
   'Don''t break the streak',
   'A few minutes is all it takes to keep your streak alive.',
   'Fires at 9pm if habit not done today AND streak ≥ 3.');
