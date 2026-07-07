DO $$
DECLARE
  v_org uuid := '83e6162d-b9c3-4424-9fd3-7d40397eac85';
  v_q_type uuid;
BEGIN
  -- 1) Re-seed support_type options
  SELECT id INTO v_q_type
  FROM public.question_definitions
  WHERE key = 'onb_support_agent_support_type'
    AND organisation_id = v_org
  LIMIT 1;

  IF v_q_type IS NOT NULL THEN
    DELETE FROM public.question_options WHERE question_id = v_q_type;

    INSERT INTO public.question_options (id, organisation_id, question_id, value, label, order_index, status, source_type, root_id)
    VALUES
      (gen_random_uuid(), v_org, v_q_type, 'stay_on_track', 'Stay on track',  0, 'active','system_seeded', gen_random_uuid()),
      (gen_random_uuid(), v_org, v_q_type, 'mood_support',  'Mood support',   1, 'active','system_seeded', gen_random_uuid()),
      (gen_random_uuid(), v_org, v_q_type, 'reflection',    'Reflection',     2, 'active','system_seeded', gen_random_uuid()),
      (gen_random_uuid(), v_org, v_q_type, 'custom',        'Something else', 3, 'active','system_seeded', gen_random_uuid());
  END IF;

  -- 2) Hard-delete legacy onb_daily_checkin_* artifacts
  DELETE FROM public.question_set_items
   WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key LIKE 'onb_daily_checkin%');

  DELETE FROM public.question_options
   WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key LIKE 'onb_daily_checkin%');

  DELETE FROM public.question_definitions
   WHERE key LIKE 'onb_daily_checkin%';
END $$;