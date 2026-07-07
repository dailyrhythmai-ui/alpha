-- Add onb_wake_brief_type onboarding/preference question for Dawn.
DO $$
DECLARE
  _org_id uuid;
  _q_id uuid;
  _root_id uuid;
BEGIN
  FOR _org_id IN SELECT id FROM public.organisations WHERE status = 'active' LOOP
    SELECT id, root_id INTO _q_id, _root_id
      FROM public.question_definitions
      WHERE key = 'onb_wake_brief_type'
      LIMIT 1;

    IF _q_id IS NULL THEN
      _root_id := gen_random_uuid();
      INSERT INTO public.question_definitions
        (id, root_id, organisation_id, key, prompt, response_type, metadata, output_mapping, status, version)
      VALUES (
        _root_id, _root_id, _org_id, 'onb_wake_brief_type',
        'What kind of morning brief would you like from Dawn?',
        'select',
        '{"section":"Wake Up"}'::jsonb,
        '{"target":"user_preferences","field":"wake_brief_type","category":"wake"}'::jsonb,
        'active', 1
      )
      RETURNING id INTO _q_id;
    ELSE
      UPDATE public.question_definitions
        SET prompt = 'What kind of morning brief would you like from Dawn?',
            response_type = 'select',
            metadata = '{"section":"Wake Up"}'::jsonb,
            output_mapping = '{"target":"user_preferences","field":"wake_brief_type","category":"wake"}'::jsonb,
            status = 'active',
            updated_at = now()
        WHERE id = _q_id;
    END IF;

    INSERT INTO public.question_options
      (question_id, organisation_id, value, label, order_index, root_id, status)
    VALUES
      (_q_id, _org_id, 'motivational', 'Motivational', 0, gen_random_uuid(), 'active')
    ON CONFLICT (question_id, value) DO UPDATE
      SET label = EXCLUDED.label, order_index = EXCLUDED.order_index, status = 'active', updated_at = now();
  END LOOP;
END
$$;