-- Add unique constraints required for idempotent seeding via ON CONFLICT
ALTER TABLE public.question_definitions
  ADD CONSTRAINT question_definitions_key_unique UNIQUE (key);

ALTER TABLE public.question_sets
  ADD CONSTRAINT question_sets_key_version_unique UNIQUE (key, version);

ALTER TABLE public.question_set_items
  ADD CONSTRAINT question_set_items_set_question_unique UNIQUE (question_set_id, question_id);

ALTER TABLE public.question_options
  ADD CONSTRAINT question_options_question_value_unique UNIQUE (question_id, value);

-- ============================================================
-- Seed: onboarding_core_v1 question set (16 onboarding questions)
-- Idempotent: safe to re-run; can bootstrap any new org's database.
-- ============================================================

-- 1. Question set
INSERT INTO public.question_sets (key, version, name, description, metadata)
VALUES ('onboarding_core_v1', 1, 'Onboarding Core v1', 'Default onboarding question set for the daily rhythm experience', '{}'::jsonb)
ON CONFLICT (key, version) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      metadata = EXCLUDED.metadata;

-- 2. Question definitions
INSERT INTO public.question_definitions (key, prompt, response_type, metadata, output_mapping) VALUES
  ('onb_first_name',                 'What should we call you?',                       'text',          '{"section":"Identity","subtitle":"Your first name or nickname"}'::jsonb,                                            '{"target":"user_profiles","field":"display_name"}'::jsonb),
  ('onb_wake_up_time',               'What time do you usually wake up?',              'text',          '{"section":"Wake Up","format":"time"}'::jsonb,                                                                       '{"target":"user_preferences","field":"wake_up_time","category":"schedule"}'::jsonb),
  ('onb_work_start_time',            'When does your work day start?',                 'text',          '{"section":"Work","format":"time"}'::jsonb,                                                                          '{"target":"user_preferences","field":"work_start_time","category":"schedule"}'::jsonb),
  ('onb_hydration_support_enabled',  'Want hydration reminders?',                      'boolean',       '{"section":"Wellness","subtitle":"We''ll nudge you to drink water regularly"}'::jsonb,                              '{"target":"user_preferences","field":"hydration_support_enabled","category":"wellness"}'::jsonb),
  ('onb_hydration_frequency',        'How often should we remind you?',                'single_choice', '{"section":"Wellness","subtitle":"This also sets nutrition & activity reminder frequency"}'::jsonb,                  '{"target":"user_preferences","field":"hydration_frequency","category":"wellness"}'::jsonb),
  ('onb_nutrition_support_enabled',  'Want nutrition support?',                        'boolean',       '{"section":"Wellness","subtitle":"We''ll help you stay on track with your diet goals"}'::jsonb,                     '{"target":"user_preferences","field":"nutrition_support_enabled","category":"wellness"}'::jsonb),
  ('onb_nutrition_support',          'What''s your nutrition goal?',                   'single_choice', '{"section":"Wellness"}'::jsonb,                                                                                     '{"target":"user_preferences","field":"nutrition_support","category":"wellness"}'::jsonb),
  ('onb_activity_support_enabled',   'Want activity support?',                         'boolean',       '{"section":"Wellness","subtitle":"We''ll encourage you to move throughout the day"}'::jsonb,                        '{"target":"user_preferences","field":"activity_support_enabled","category":"wellness"}'::jsonb),
  ('onb_activity_support',           'What''s your activity goal?',                    'single_choice', '{"section":"Wellness"}'::jsonb,                                                                                     '{"target":"user_preferences","field":"activity_support","category":"wellness"}'::jsonb),
  ('onb_stress_time_of_day',         'When do you usually feel most stressed?',        'text',          '{"section":"Wellness","format":"time"}'::jsonb,                                                                      '{"target":"user_preferences","field":"stress_time_of_day","category":"wellness"}'::jsonb),
  ('onb_wind_down_time',             'When do you start winding down?',                'text',          '{"section":"Wind Down","format":"time"}'::jsonb,                                                                     '{"target":"user_preferences","field":"wind_down_time","category":"schedule"}'::jsonb),
  ('onb_sleep_time',                 'When do you go to sleep?',                       'text',          '{"section":"Wind Down","format":"time"}'::jsonb,                                                                     '{"target":"user_preferences","field":"sleep_time","category":"schedule"}'::jsonb),
  ('onb_daily_checkin_enabled',      'Enable daily check-in?',                         'boolean',       '{"section":"Checkins","subtitle":"A quick daily pulse on how you''re doing"}'::jsonb,                                '{"target":"user_routines","routine_key":"daily_checkin","field":"enabled"}'::jsonb),
  ('onb_daily_checkin_support',      'What would you like to check in on?',            'single_choice', '{"section":"Checkins"}'::jsonb,                                                                                     '{"target":"user_routines","routine_key":"daily_checkin","field":"support"}'::jsonb),
  ('onb_daily_checkin_delivery',     'How should we reach you?',                       'single_choice', '{"section":"Checkins"}'::jsonb,                                                                                     '{"target":"user_routines","routine_key":"daily_checkin","field":"delivery"}'::jsonb),
  ('onb_daily_checkin_time',         'What time works best?',                          'text',          '{"section":"Checkins","format":"time"}'::jsonb,                                                                      '{"target":"user_routines","routine_key":"daily_checkin","field":"time"}'::jsonb)
ON CONFLICT (key) DO UPDATE
  SET prompt = EXCLUDED.prompt,
      response_type = EXCLUDED.response_type,
      metadata = EXCLUDED.metadata,
      output_mapping = EXCLUDED.output_mapping;

-- 3. Question options (for single_choice questions)
INSERT INTO public.question_options (question_id, value, label, order_index, metadata)
SELECT qd.id, opt.value, opt.label, opt.order_index, '{}'::jsonb
FROM public.question_definitions qd
JOIN (VALUES
  ('onb_hydration_frequency', '1_hour',           '1 hour',            0),
  ('onb_hydration_frequency', '2_hours',          '2 hours',           1),
  ('onb_hydration_frequency', '3_hours',          '3 hours',           2),
  ('onb_hydration_frequency', '4_hours',          '4 hours',           3),
  ('onb_hydration_frequency', '6_hours',          '6 hours',           4),
  ('onb_hydration_frequency', '12_hours',         '12 hours',          5),
  ('onb_nutrition_support',   'more_veg',         'More vegetables',   0),
  ('onb_nutrition_support',   'less_carbs',       'Less carbohydrates',1),
  ('onb_nutrition_support',   'less_sugar',       'Less sugar',        2),
  ('onb_nutrition_support',   'more_protein',     'More protein',      3),
  ('onb_nutrition_support',   'smaller_portions', 'Smaller portions',  4),
  ('onb_nutrition_support',   'less_junk',        'Eat less junk',     5),
  ('onb_activity_support',    'gain_weight',      'Gain weight',       0),
  ('onb_activity_support',    'stay_active',      'Stay active',       1),
  ('onb_activity_support',    'lose_weight',      'Lose weight',       2),
  ('onb_daily_checkin_support',  'general_check', 'General check',     0),
  ('onb_daily_checkin_support',  'mood_check',    'Mood check',        1),
  ('onb_daily_checkin_support',  'reflection',    'Reflection',        2),
  ('onb_daily_checkin_delivery', 'notification',  'Notification',      0),
  ('onb_daily_checkin_delivery', 'message',       'Message',           1),
  ('onb_daily_checkin_delivery', 'whatsapp',      'WhatsApp',          2),
  ('onb_daily_checkin_delivery', 'call',          'Call',              3)
) AS opt(question_key, value, label, order_index)
  ON qd.key = opt.question_key
ON CONFLICT (question_id, value) DO UPDATE
  SET label = EXCLUDED.label,
      order_index = EXCLUDED.order_index,
      metadata = EXCLUDED.metadata;

-- 4. Question set items (linking questions to the set with order + visibility rules)
INSERT INTO public.question_set_items (question_set_id, question_id, order_index, required, conditional_logic)
SELECT qs.id, qd.id, item.order_index, item.required, item.conditional_logic
FROM public.question_sets qs
CROSS JOIN public.question_definitions qd
JOIN (VALUES
  ('onb_first_name',                 0,  true,  NULL::jsonb),
  ('onb_wake_up_time',               1,  false, NULL::jsonb),
  ('onb_work_start_time',            2,  false, NULL::jsonb),
  ('onb_hydration_support_enabled',  3,  false, NULL::jsonb),
  ('onb_hydration_frequency',        4,  false, '{"field":"onb_hydration_support_enabled","op":"eq","value":true}'::jsonb),
  ('onb_nutrition_support_enabled',  5,  false, NULL::jsonb),
  ('onb_nutrition_support',          6,  false, '{"field":"onb_nutrition_support_enabled","op":"eq","value":true}'::jsonb),
  ('onb_activity_support_enabled',   7,  false, NULL::jsonb),
  ('onb_activity_support',           8,  false, '{"field":"onb_activity_support_enabled","op":"eq","value":true}'::jsonb),
  ('onb_stress_time_of_day',         9,  false, NULL::jsonb),
  ('onb_wind_down_time',             10, false, NULL::jsonb),
  ('onb_sleep_time',                 11, false, NULL::jsonb),
  ('onb_daily_checkin_enabled',      12, false, NULL::jsonb),
  ('onb_daily_checkin_support',      13, false, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb),
  ('onb_daily_checkin_delivery',     15, false, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb),
  ('onb_daily_checkin_time',         16, false, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb)
) AS item(question_key, order_index, required, conditional_logic)
  ON qd.key = item.question_key
WHERE qs.key = 'onboarding_core_v1' AND qs.version = 1
ON CONFLICT (question_set_id, question_id) DO UPDATE
  SET order_index = EXCLUDED.order_index,
      required = EXCLUDED.required,
      conditional_logic = EXCLUDED.conditional_logic;
