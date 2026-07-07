
DO $$
DECLARE
  _org uuid := '59975803-052c-43ba-8c39-e2f446510c98';
  _wake_set_id uuid;
  _q1 uuid; _q2 uuid; _q3 uuid;
  _i1 uuid := gen_random_uuid();
  _i2 uuid := gen_random_uuid();
  _i3 uuid := gen_random_uuid();
  _o1 uuid := gen_random_uuid();
  _o2 uuid := gen_random_uuid();
  _o3 uuid := gen_random_uuid();
  _status_qid uuid;
BEGIN
  SELECT id INTO _wake_set_id FROM question_sets WHERE organisation_id=_org AND key='wake_up_daily' LIMIT 1;

  INSERT INTO question_definitions(id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (gen_random_uuid(), gen_random_uuid(), _org, 'wak_wake_up_actual',
          'What time did you actually wake up?', 'text',
          '{"format":"time","section":"Wake Up","owner_agent_key":"wake_up_agent"}'::jsonb,
          'active','system_seeded')
  RETURNING id INTO _q1;
  UPDATE question_definitions SET root_id = _q1 WHERE id = _q1;

  INSERT INTO question_definitions(id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (gen_random_uuid(), gen_random_uuid(), _org, 'wak_wake_up_status',
          'How are you feeling waking up?', 'single_select',
          '{"section":"Wake Up","owner_agent_key":"wake_up_agent"}'::jsonb,
          'active','system_seeded')
  RETURNING id INTO _q2;
  UPDATE question_definitions SET root_id = _q2 WHERE id = _q2;

  INSERT INTO question_definitions(id, root_id, organisation_id, key, prompt, response_type, metadata, status, source_type)
  VALUES (gen_random_uuid(), gen_random_uuid(), _org, 'wak_daily_brief_useful',
          'Was the morning brief useful?', 'boolean',
          '{"section":"Wake Up","owner_agent_key":"wake_up_agent"}'::jsonb,
          'active','system_seeded')
  RETURNING id INTO _q3;
  UPDATE question_definitions SET root_id = _q3 WHERE id = _q3;

  INSERT INTO question_set_items(id, root_id, organisation_id, question_set_id, question_id, order_index, status, source_type)
  VALUES (_i1, _i1, _org, _wake_set_id, _q1, 1, 'active', 'system_seeded'),
         (_i2, _i2, _org, _wake_set_id, _q2, 2, 'active', 'system_seeded'),
         (_i3, _i3, _org, _wake_set_id, _q3, 3, 'active', 'system_seeded');

  INSERT INTO agent_question_mappings
    (organisation_id, agent_key, source_question_set_key, source_question_key,
     target_table, target_question_set_key, target_question_key, status, source_type)
  VALUES
    (_org, 'wake_up_agent', 'wake_up_daily', 'wak_wake_up_actual',
     'progress_logs', 'progress_daily_v1', 'prg_wake_up_actual', 'active', 'system_seeded'),
    (_org, 'wake_up_agent', 'wake_up_daily', 'wak_wake_up_status',
     'progress_logs', 'progress_daily_v1', 'prg_wake_up_status', 'active', 'system_seeded'),
    (_org, 'wake_up_agent', 'wake_up_daily', 'wak_daily_brief_useful',
     'progress_logs', 'progress_daily_v1', 'prg_daily_brief_useful', 'active', 'system_seeded');

  SELECT id INTO _status_qid FROM question_definitions
   WHERE organisation_id=_org AND key='prg_wake_up_status' AND status='active' LIMIT 1;

  UPDATE question_options SET order_index = 0 WHERE question_id = _status_qid AND value = 'great';
  UPDATE question_options SET order_index = 2 WHERE question_id = _status_qid AND value = 'okay';
  UPDATE question_options SET order_index = 4 WHERE question_id = _status_qid AND value = 'rough';

  INSERT INTO question_options(id, root_id, organisation_id, question_id, value, label, order_index, status, source_type)
  VALUES
    (_o1, _o1, _org, _status_qid, 'refreshed',   'Felt refreshed', 1, 'active', 'system_seeded'),
    (_o2, _o2, _org, _status_qid, 'groggy',      'Bit groggy',     3, 'active', 'system_seeded'),
    (_o3, _o3, _org, _status_qid, 'rough_start', 'Rough start',    5, 'active', 'system_seeded');
END $$;
