
DO $$
DECLARE
  org RECORD;
  qs_id uuid;
  q1_id uuid;
  q2_id uuid;
  q3_id uuid;
  qsi_id uuid;
BEGIN
  FOR org IN SELECT id FROM organisations WHERE status = 'active' LOOP
    SELECT id INTO qs_id
    FROM question_sets
    WHERE organisation_id = org.id
      AND key = 'progress_daily_v1'
      AND status = 'active'
    ORDER BY version DESC
    LIMIT 1;
    IF qs_id IS NULL THEN CONTINUE; END IF;

    -- 1. question_definitions (self-referencing root_id)
    IF NOT EXISTS (SELECT 1 FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_water_glasses') THEN
      q1_id := gen_random_uuid();
      INSERT INTO question_definitions (id, root_id, organisation_id, key, prompt, response_type, status, source_type, version, metadata)
      VALUES (q1_id, q1_id, org.id, 'prg_water_glasses',
              'How many glasses of water did you have today?',
              'number', 'active', 'system_seeded', 1,
              '{"min":0,"max":30,"step":1,"unit":"glasses","section":"Wellness","section_order":3,"question_order":9}'::jsonb);
    ELSE
      SELECT id INTO q1_id FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_water_glasses';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_meals_count') THEN
      q2_id := gen_random_uuid();
      INSERT INTO question_definitions (id, root_id, organisation_id, key, prompt, response_type, status, source_type, version, metadata)
      VALUES (q2_id, q2_id, org.id, 'prg_meals_count',
              'How many proper meals did you have today?',
              'number', 'active', 'system_seeded', 1,
              '{"min":0,"max":10,"step":1,"unit":"meals","section":"Wellness","section_order":3,"question_order":10}'::jsonb);
    ELSE
      SELECT id INTO q2_id FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_meals_count';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_movement_minutes') THEN
      q3_id := gen_random_uuid();
      INSERT INTO question_definitions (id, root_id, organisation_id, key, prompt, response_type, status, source_type, version, metadata)
      VALUES (q3_id, q3_id, org.id, 'prg_movement_minutes',
              'How many minutes of intentional movement today?',
              'number', 'active', 'system_seeded', 1,
              '{"min":0,"max":600,"step":5,"unit":"minutes","section":"Wellness","section_order":3,"question_order":11}'::jsonb);
    ELSE
      SELECT id INTO q3_id FROM question_definitions WHERE organisation_id = org.id AND key = 'prg_movement_minutes';
    END IF;

    -- 2. question_set_items (self-referencing root_id, free order_indices 29/30/31)
    IF NOT EXISTS (SELECT 1 FROM question_set_items WHERE question_set_id = qs_id AND question_id = q1_id) THEN
      qsi_id := gen_random_uuid();
      INSERT INTO question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, status, source_type, required)
      VALUES (qsi_id, qsi_id, org.id, qs_id, q1_id, 29, 'active', 'system_seeded', false);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM question_set_items WHERE question_set_id = qs_id AND question_id = q2_id) THEN
      qsi_id := gen_random_uuid();
      INSERT INTO question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, status, source_type, required)
      VALUES (qsi_id, qsi_id, org.id, qs_id, q2_id, 30, 'active', 'system_seeded', false);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM question_set_items WHERE question_set_id = qs_id AND question_id = q3_id) THEN
      qsi_id := gen_random_uuid();
      INSERT INTO question_set_items (id, root_id, organisation_id, question_set_id, question_id, order_index, status, source_type, required)
      VALUES (qsi_id, qsi_id, org.id, qs_id, q3_id, 31, 'active', 'system_seeded', false);
    END IF;

    -- 3. analytics_mappings (linear scoring against target)
    IF NOT EXISTS (SELECT 1 FROM analytics_mappings WHERE organisation_id = org.id AND question_key = 'prg_water_glasses') THEN
      INSERT INTO analytics_mappings (organisation_id, question_set_key, question_key, analytics_key, analytics_label, canonical_key, signal_type, value_type, value_direction, scoring_method, scoring_config, source_domain, source_table, agent_key, source_type, status)
      VALUES (org.id, 'progress_daily_v1', 'prg_water_glasses', 'wellness.water_glasses', 'Water (glasses)', 'wellness.water_glasses', 'count', 'numeric', 'higher_better', 'linear', '{"target":8}'::jsonb, 'wellbeing', 'progress_logs', 'wellbeing_agent', 'system_seeded', 'active');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM analytics_mappings WHERE organisation_id = org.id AND question_key = 'prg_meals_count') THEN
      INSERT INTO analytics_mappings (organisation_id, question_set_key, question_key, analytics_key, analytics_label, canonical_key, signal_type, value_type, value_direction, scoring_method, scoring_config, source_domain, source_table, agent_key, source_type, status)
      VALUES (org.id, 'progress_daily_v1', 'prg_meals_count', 'wellness.meals_count', 'Meals', 'wellness.meals_count', 'count', 'numeric', 'higher_better', 'linear', '{"target":3}'::jsonb, 'wellbeing', 'progress_logs', 'wellbeing_agent', 'system_seeded', 'active');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM analytics_mappings WHERE organisation_id = org.id AND question_key = 'prg_movement_minutes') THEN
      INSERT INTO analytics_mappings (organisation_id, question_set_key, question_key, analytics_key, analytics_label, canonical_key, signal_type, value_type, value_direction, scoring_method, scoring_config, source_domain, source_table, agent_key, source_type, status)
      VALUES (org.id, 'progress_daily_v1', 'prg_movement_minutes', 'wellness.movement_minutes', 'Movement (minutes)', 'wellness.movement_minutes', 'count', 'numeric', 'higher_better', 'linear', '{"target":30}'::jsonb, 'wellbeing', 'progress_logs', 'wellbeing_agent', 'system_seeded', 'active');
    END IF;
  END LOOP;
END $$;
