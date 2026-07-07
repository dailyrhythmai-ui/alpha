DO $$
DECLARE
  _org_id uuid;
  _set_id uuid;
  _q_id uuid;
  _opts jsonb := jsonb_build_array(
    jsonb_build_object('value','walking','label','Walking'),
    jsonb_build_object('value','running','label','Running'),
    jsonb_build_object('value','cycling','label','Cycling'),
    jsonb_build_object('value','bus','label','Bus'),
    jsonb_build_object('value','train','label','Train'),
    jsonb_build_object('value','car','label','Car'),
    jsonb_build_object('value','boat','label','Boat'),
    jsonb_build_object('value','plane','label','Plane')
  );
  _opt jsonb;
  _idx int := 0;
BEGIN
  SELECT id INTO _org_id FROM organisations WHERE status='active' ORDER BY created_at LIMIT 1;
  SELECT id INTO _set_id FROM question_sets
    WHERE organisation_id=_org_id AND surface_key='onboarding' AND status='active'
    ORDER BY version DESC LIMIT 1;

  SELECT id INTO _q_id FROM question_definitions
    WHERE organisation_id=_org_id AND key='onb_transport_mode' AND status='active';

  IF _q_id IS NULL THEN
    _q_id := gen_random_uuid();
    INSERT INTO question_definitions (
      id, organisation_id, key, prompt, response_type,
      output_mapping, metadata, version, root_id, status, source_type
    ) VALUES (
      _q_id, _org_id, 'onb_transport_mode',
      'How do you usually get to work?',
      'multi_select',
      jsonb_build_object('target','user_preferences','field','transport_mode','category','work'),
      jsonb_build_object('section','Work','short_label','Travel','home_group','Work'),
      1, _q_id, 'active', 'system_seeded'
    );

    FOR _opt IN SELECT * FROM jsonb_array_elements(_opts) LOOP
      INSERT INTO question_options (
        organisation_id, question_id, value, label, order_index,
        metadata, root_id, status, source_type
      ) VALUES (
        _org_id, _q_id, _opt->>'value', _opt->>'label', _idx,
        '{}'::jsonb, gen_random_uuid(), 'active', 'system_seeded'
      );
      _idx := _idx + 1;
    END LOOP;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM question_set_items
      WHERE question_set_id=_set_id AND question_id=_q_id AND status='active'
  ) THEN
    INSERT INTO question_set_items (
      question_set_id, question_id, order_index, required,
      organisation_id, status, source_type, root_id
    ) VALUES (
      _set_id, _q_id, 3, false,
      _org_id, 'active', 'system_seeded', gen_random_uuid()
    );
  END IF;
END $$;