
DO $$
DECLARE
  v_org uuid := '83e6162d-b9c3-4424-9fd3-7d40397eac85';
  v_qset uuid := '88b00009-7158-4d0a-8d8e-00f168aa9082';
  v_q_enabled uuid := gen_random_uuid();
  v_q_channel uuid := gen_random_uuid();
  v_q_phone uuid := gen_random_uuid();
  v_q_time uuid := gen_random_uuid();
  v_q_type uuid := gen_random_uuid();
BEGIN
  -- 1) Archive old questions + their set items + their options
  UPDATE public.question_set_items
     SET status='archived', updated_at=now()
   WHERE question_set_id = v_qset
     AND question_id IN (
       SELECT id FROM public.question_definitions WHERE key LIKE 'onb_daily_checkin%'
     );

  UPDATE public.question_options
     SET status='archived', updated_at=now()
   WHERE question_id IN (
     SELECT id FROM public.question_definitions WHERE key LIKE 'onb_daily_checkin%'
   );

  UPDATE public.question_definitions
     SET status='archived', updated_at=now()
   WHERE key LIKE 'onb_daily_checkin%';

  -- 2) Insert the five new support_agent setup questions
  INSERT INTO public.question_definitions
    (id, organisation_id, key, prompt, response_type, metadata, output_mapping, status, source_type, version, root_id)
  VALUES
    (v_q_enabled, v_org, 'onb_support_agent_enabled',
     'Would you like a daily check-in from your Support Agent?',
     'boolean',
     '{"section":"Support Agent","subtitle":"A daily nudge to see how you''re doing"}'::jsonb,
     '{"target":"support_routines","routine_key":"daily_checkin","agent_key":"support_agent","field":"enabled"}'::jsonb,
     'active','system_seeded',1, v_q_enabled),

    (v_q_channel, v_org, 'onb_support_agent_channel',
     'How should your Support Agent reach you?',
     'single_choice',
     '{"section":"Support Agent","visible_when":{"op":"eq","field":"onb_support_agent_enabled","value":true}}'::jsonb,
     '{"target":"support_routines","routine_key":"daily_checkin","agent_key":"support_agent","field":"channel"}'::jsonb,
     'active','system_seeded',1, v_q_channel),

    (v_q_phone, v_org, 'onb_support_agent_phone',
     'What phone number should we use?',
     'phone',
     '{"section":"Support Agent","subtitle":"Used for SMS, WhatsApp or call check-ins","visible_when":{"all":[{"op":"eq","field":"onb_support_agent_enabled","value":true},{"op":"in","field":"onb_support_agent_channel","value":["sms","whatsapp","voice"]}]}}'::jsonb,
     '{"target":"support_routines","routine_key":"daily_checkin","agent_key":"support_agent","field":"phone_number"}'::jsonb,
     'active','system_seeded',1, v_q_phone),

    (v_q_time, v_org, 'onb_support_agent_time',
     'What time of day works best?',
     'text',
     '{"section":"Support Agent","format":"time","visible_when":{"op":"eq","field":"onb_support_agent_enabled","value":true}}'::jsonb,
     '{"target":"support_routines","routine_key":"daily_checkin","agent_key":"support_agent","field":"scheduled_time"}'::jsonb,
     'active','system_seeded',1, v_q_time),

    (v_q_type, v_org, 'onb_support_agent_support_type',
     'What kind of support would you like?',
     'single_choice',
     '{"section":"Support Agent","visible_when":{"op":"eq","field":"onb_support_agent_enabled","value":true}}'::jsonb,
     '{"target":"support_routines","routine_key":"daily_checkin","agent_key":"support_agent","field":"support_type"}'::jsonb,
     'active','system_seeded',1, v_q_type);

  -- 3) Options for channel
  INSERT INTO public.question_options (id, organisation_id, question_id, value, label, order_index, status, source_type, root_id)
  VALUES
    (gen_random_uuid(), v_org, v_q_channel, 'in_app',   'In-app notification', 0, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_channel, 'sms',      'SMS',                  1, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_channel, 'whatsapp', 'WhatsApp',             2, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_channel, 'voice',    'Voice call',           3, 'active','system_seeded', gen_random_uuid());

  -- 4) Options for support_type
  INSERT INTO public.question_options (id, organisation_id, question_id, value, label, order_index, status, source_type, root_id)
  VALUES
    (gen_random_uuid(), v_org, v_q_type, 'general',   'General check-in', 0, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_type, 'mood',      'Mood',             1, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_type, 'wind_down', 'Wind down',        2, 'active','system_seeded', gen_random_uuid()),
    (gen_random_uuid(), v_org, v_q_type, 'custom',    'Custom focus',     3, 'active','system_seeded', gen_random_uuid());

  -- 5) Set items at order 12-16
  INSERT INTO public.question_set_items
    (id, organisation_id, question_set_id, question_id, order_index, required, status, source_type, root_id, conditional_logic)
  VALUES
    (gen_random_uuid(), v_org, v_qset, v_q_enabled, 12, true, 'active','system_seeded', gen_random_uuid(), NULL),
    (gen_random_uuid(), v_org, v_qset, v_q_channel, 13, false,'active','system_seeded', gen_random_uuid(),
       '{"op":"eq","field":"onb_support_agent_enabled","value":true}'::jsonb),
    (gen_random_uuid(), v_org, v_qset, v_q_phone,   14, false,'active','system_seeded', gen_random_uuid(),
       '{"all":[{"op":"eq","field":"onb_support_agent_enabled","value":true},{"op":"in","field":"onb_support_agent_channel","value":["sms","whatsapp","voice"]}]}'::jsonb),
    (gen_random_uuid(), v_org, v_qset, v_q_time,    15, false,'active','system_seeded', gen_random_uuid(),
       '{"op":"eq","field":"onb_support_agent_enabled","value":true}'::jsonb),
    (gen_random_uuid(), v_org, v_qset, v_q_type,    16, false,'active','system_seeded', gen_random_uuid(),
       '{"op":"eq","field":"onb_support_agent_enabled","value":true}'::jsonb);
END $$;
