-- ============================================================
-- Support agent: time-window question sets + definitions + items
-- ============================================================

DO $mig$
DECLARE
  _org uuid := '83e6162d-b9c3-4424-9fd3-7d40397eac85';

  -- definition ids
  qd_sleep uuid;
  qd_wake uuid;
  qd_working uuid;
  qd_wfh uuid;
  qd_arrived uuid;
  qd_hydration uuid;
  qd_nutrition uuid;
  qd_activity uuid;
  qd_winddown uuid;
  qd_mood uuid;
  qd_reflection uuid;
  qd_ontrack uuid;

  -- set ids
  qs_morning uuid;
  qs_afternoon uuid;
  qs_evening uuid;
  qs_tail uuid;
BEGIN
  ----------------------------------------------------------------
  -- 1. Question definitions (insert if missing, capture id)
  ----------------------------------------------------------------
  qd_sleep := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_sleep, qd_sleep, _org, 'sup_sleep_status', 'How did you sleep last night?', 'single_select',
          '{"section":"Sleep","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_sleep FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_sleep_status' AND status='active' LIMIT 1;

  qd_wake := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_wake, qd_wake, _org, 'sup_wake_up_status', 'Did you wake up around the time you wanted?', 'single_select',
          '{"section":"Wake Up","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_wake FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_wake_up_status' AND status='active' LIMIT 1;

  qd_working := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_working, qd_working, _org, 'sup_working_today', 'Are you working today?', 'boolean',
          '{"section":"Work","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_working FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_working_today' AND status='active' LIMIT 1;

  qd_wfh := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_wfh, qd_wfh, _org, 'sup_working_from_home', 'Working from home today?', 'boolean',
          '{"section":"Work","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_wfh FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_working_from_home' AND status='active' LIMIT 1;

  qd_arrived := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_arrived, qd_arrived, _org, 'sup_arrived_work_on_time', 'Did you get to work on time?', 'boolean',
          '{"section":"Work","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_arrived FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_arrived_work_on_time' AND status='active' LIMIT 1;

  qd_hydration := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_hydration, qd_hydration, _org, 'sup_hydration_status', 'How''s your hydration been?', 'single_select',
          '{"section":"Wellness","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_hydration FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_hydration_status' AND status='active' LIMIT 1;

  qd_nutrition := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_nutrition, qd_nutrition, _org, 'sup_nutrition_status', 'How has food been today?', 'single_select',
          '{"section":"Wellness","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_nutrition FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_nutrition_status' AND status='active' LIMIT 1;

  qd_activity := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_activity, qd_activity, _org, 'sup_activity_status', 'How active have you been?', 'single_select',
          '{"section":"Wellness","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_activity FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_activity_status' AND status='active' LIMIT 1;

  qd_winddown := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_winddown, qd_winddown, _org, 'sup_wind_down_on_time', 'Are you planning to wind down on time?', 'boolean',
          '{"section":"Wind Down","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_winddown FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_wind_down_on_time' AND status='active' LIMIT 1;

  qd_mood := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_mood, qd_mood, _org, 'sup_mood_status', 'How are you feeling?', 'single_select',
          '{"section":"Wellness","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_mood FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_mood_status' AND status='active' LIMIT 1;

  qd_reflection := gen_random_uuid();
  INSERT INTO public.question_definitions (id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (qd_reflection, qd_reflection, _org, 'sup_reflection_summary', 'Anything you want to reflect on or log?', 'long_text',
          '{"section":"Reflection","required":false}'::jsonb, 'active', 'system_seeded')
  ON CONFLICT DO NOTHING;
  SELECT id INTO qd_reflection FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_reflection_summary' AND status='active' LIMIT 1;

  -- existing
  SELECT id INTO qd_ontrack FROM public.question_definitions
   WHERE organisation_id=_org AND key='sup_on_track' AND status='active' LIMIT 1;

  ----------------------------------------------------------------
  -- 2. Question sets (one per time window + tail)
  ----------------------------------------------------------------
  qs_morning := gen_random_uuid();
  INSERT INTO public.question_sets (id, root_id, organisation_id, key, version, name, description, surface_key, owner_agent_key, status, source_type, metadata)
  VALUES (qs_morning, qs_morning, _org, 'support_morning_v1', 1, 'Support morning check-in',
          'Morning time-window opener for the support agent.', 'support', 'support_agent', 'active', 'system_seeded',
          jsonb_build_object(
            'time_window','morning',
            'opening_prompt','Good morning — how did your morning go? Did you sleep well, and did you wake up around the time you wanted?'
          ))
  ON CONFLICT DO NOTHING;
  SELECT id INTO qs_morning FROM public.question_sets
   WHERE organisation_id=_org AND key='support_morning_v1' AND status='active' LIMIT 1;

  qs_afternoon := gen_random_uuid();
  INSERT INTO public.question_sets (id, root_id, organisation_id, key, version, name, description, surface_key, owner_agent_key, status, source_type, metadata)
  VALUES (qs_afternoon, qs_afternoon, _org, 'support_afternoon_v1', 1, 'Support afternoon check-in',
          'Afternoon time-window opener for the support agent.', 'support', 'support_agent', 'active', 'system_seeded',
          jsonb_build_object(
            'time_window','afternoon',
            'opening_prompt','Hope your day’s going okay — how has it been so far? If you were working, did you get to work on time, and how are hydration, food, and movement going?'
          ))
  ON CONFLICT DO NOTHING;
  SELECT id INTO qs_afternoon FROM public.question_sets
   WHERE organisation_id=_org AND key='support_afternoon_v1' AND status='active' LIMIT 1;

  qs_evening := gen_random_uuid();
  INSERT INTO public.question_sets (id, root_id, organisation_id, key, version, name, description, surface_key, owner_agent_key, status, source_type, metadata)
  VALUES (qs_evening, qs_evening, _org, 'support_evening_v1', 1, 'Support evening check-in',
          'Evening time-window opener for the support agent.', 'support', 'support_agent', 'active', 'system_seeded',
          jsonb_build_object(
            'time_window','evening',
            'opening_prompt','Hope your day went alright — how did things go overall, and are you planning to wind down?'
          ))
  ON CONFLICT DO NOTHING;
  SELECT id INTO qs_evening FROM public.question_sets
   WHERE organisation_id=_org AND key='support_evening_v1' AND status='active' LIMIT 1;

  qs_tail := gen_random_uuid();
  INSERT INTO public.question_sets (id, root_id, organisation_id, key, version, name, description, surface_key, owner_agent_key, status, source_type, metadata)
  VALUES (qs_tail, qs_tail, _org, 'support_tail_v1', 1, 'Support tail questions',
          'Three discrete questions asked after every support check-in (on-track, mood, reflection).',
          'support', 'support_agent', 'active', 'system_seeded',
          jsonb_build_object('time_window','any'))
  ON CONFLICT DO NOTHING;
  SELECT id INTO qs_tail FROM public.question_sets
   WHERE organisation_id=_org AND key='support_tail_v1' AND status='active' LIMIT 1;

  ----------------------------------------------------------------
  -- 3. question_set_items
  ----------------------------------------------------------------
  -- Morning
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_morning, qd_sleep, 0, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_morning AND question_id=qd_sleep AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_morning, qd_wake, 1, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_morning AND question_id=qd_wake AND status='active');

  -- Afternoon
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_working, 0, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_working AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_wfh, 1, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_wfh AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_arrived, 2, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_arrived AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_hydration, 3, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_hydration AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_nutrition, 4, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_nutrition AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_afternoon, qd_activity, 5, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_afternoon AND question_id=qd_activity AND status='active');

  -- Evening
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_evening, qd_winddown, 0, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_evening AND question_id=qd_winddown AND status='active');

  -- Tail (always asked)
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_tail, qd_ontrack, 0, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_tail AND question_id=qd_ontrack AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_tail, qd_mood, 1, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_tail AND question_id=qd_mood AND status='active');
  INSERT INTO public.question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, required, status, source_type)
  SELECT gen_random_uuid(), gen_random_uuid(), _org, qs_tail, qd_reflection, 2, false, 'active', 'system_seeded'
  WHERE NOT EXISTS (SELECT 1 FROM public.question_set_items WHERE question_set_id=qs_tail AND question_id=qd_reflection AND status='active');
END
$mig$;