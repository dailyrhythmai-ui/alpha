DO $$
DECLARE
  _org RECORD;
  _set_id uuid;
  _q_hydr_id uuid;
  _q_act_id uuid;
  _max_order int;
BEGIN
  FOR _org IN SELECT id FROM public.organisations WHERE status = 'active' LOOP
    SELECT id INTO _set_id
      FROM public.question_sets
      WHERE organisation_id = _org.id
        AND key = 'onboarding_core_v1'
        AND status = 'active'
      LIMIT 1;
    IF _set_id IS NULL THEN CONTINUE; END IF;

    -- 1. onb_hydration_support_type ----------------------------------
    SELECT id INTO _q_hydr_id
      FROM public.question_definitions
      WHERE organisation_id = _org.id
        AND key = 'onb_hydration_support_type'
        AND status = 'active'
      LIMIT 1;

    IF _q_hydr_id IS NULL THEN
      _q_hydr_id := gen_random_uuid();
      INSERT INTO public.question_definitions (
        id, organisation_id, key, prompt, response_type, metadata,
        output_mapping, source_type, status, version, root_id
      ) VALUES (
        _q_hydr_id, _org.id,
        'onb_hydration_support_type',
        'How do you want to improve hydration?',
        'multi_choice',
        jsonb_build_object('section','Wellness','subtitle','Pick what you want to cut down or add'),
        jsonb_build_object('field','hydration_support_type','target','user_preferences','category','wellness'),
        'system_seeded','active',1,_q_hydr_id
      );

      INSERT INTO public.question_options
        (question_id, value, label, order_index, organisation_id, root_id)
      SELECT _q_hydr_id, v.value, v.label, v.ord, _org.id, gen_random_uuid()
      FROM (VALUES
        ('reduce_fizzy','Cut fizzy drinks',0),
        ('reduce_sugary','Cut sugary drinks',1),
        ('replace_with_water','Replace with water',2),
        ('add_electrolytes','Add electrolytes',3),
        ('warm_drinks','More warm drinks',4)
      ) AS v(value,label,ord);
    END IF;

    -- 2. onb_activity_type -------------------------------------------
    SELECT id INTO _q_act_id
      FROM public.question_definitions
      WHERE organisation_id = _org.id
        AND key = 'onb_activity_type'
        AND status = 'active'
      LIMIT 1;

    IF _q_act_id IS NULL THEN
      _q_act_id := gen_random_uuid();
      INSERT INTO public.question_definitions (
        id, organisation_id, key, prompt, response_type, metadata,
        output_mapping, source_type, status, version, root_id
      ) VALUES (
        _q_act_id, _org.id,
        'onb_activity_type',
        'What kinds of activity do you do?',
        'multi_choice',
        jsonb_build_object('section','Wellness','subtitle','Pick all that apply'),
        jsonb_build_object('field','activity_type','target','user_preferences','category','wellness'),
        'system_seeded','active',1,_q_act_id
      );

      INSERT INTO public.question_options
        (question_id, value, label, order_index, organisation_id, root_id)
      SELECT _q_act_id, v.value, v.label, v.ord, _org.id, gen_random_uuid()
      FROM (VALUES
        ('walking','Walking',0),
        ('running','Running',1),
        ('cycling','Cycling',2),
        ('strength','Strength / gym',3),
        ('yoga','Yoga / pilates',4),
        ('sports','Sports',5),
        ('home_workout','Home workout',6)
      ) AS v(value,label,ord);
    END IF;

    -- 3. Wire both into the active onboarding set ---------------------
    SELECT COALESCE(MAX(order_index), -1) INTO _max_order
      FROM public.question_set_items
      WHERE question_set_id = _set_id;

    IF NOT EXISTS (
      SELECT 1 FROM public.question_set_items
      WHERE question_set_id = _set_id AND question_id = _q_hydr_id
    ) THEN
      INSERT INTO public.question_set_items (
        question_set_id, question_id, order_index, required,
        organisation_id, status, source_type, root_id
      ) VALUES (
        _set_id, _q_hydr_id, _max_order + 1, false,
        _org.id, 'active', 'system_seeded', gen_random_uuid()
      );
      _max_order := _max_order + 1;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.question_set_items
      WHERE question_set_id = _set_id AND question_id = _q_act_id
    ) THEN
      INSERT INTO public.question_set_items (
        question_set_id, question_id, order_index, required,
        organisation_id, status, source_type, root_id
      ) VALUES (
        _set_id, _q_act_id, _max_order + 1, false,
        _org.id, 'active', 'system_seeded', gen_random_uuid()
      );
    END IF;

    -- 4. Convert onb_nutrition_support to multi_choice ---------------
    UPDATE public.question_definitions
      SET response_type = 'multi_choice', updated_at = now()
      WHERE organisation_id = _org.id
        AND key = 'onb_nutrition_support'
        AND response_type = 'single_choice';
  END LOOP;
END $$;

-- Migrate existing scalar answers into single-item arrays.
UPDATE public.user_preferences
  SET answer = jsonb_build_array(answer),
      response_type = 'multi_choice',
      updated_at = now()
  WHERE question_key = 'onb_nutrition_support'
    AND jsonb_typeof(answer) = 'string';

UPDATE public.user_preferences
  SET response_type = 'multi_choice', updated_at = now()
  WHERE question_key = 'onb_nutrition_support'
    AND response_type <> 'multi_choice';