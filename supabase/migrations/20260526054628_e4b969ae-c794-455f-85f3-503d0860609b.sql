-- Canonicalise onb_support_agent_support_type options to: general | custom | reflection
DO $$
DECLARE _q record;
BEGIN
  FOR _q IN
    SELECT id, organisation_id
      FROM public.question_definitions
     WHERE key = 'onb_support_agent_support_type'
       AND status = 'active'
  LOOP
    -- Archive any active option not in the canonical set
    UPDATE public.question_options
       SET status = 'archived', updated_at = now()
     WHERE question_id = _q.id
       AND status = 'active'
       AND value NOT IN ('general','custom','reflection');

    -- Upsert canonical options (update label/description/order if present, insert if missing)
    -- general
    IF EXISTS (SELECT 1 FROM public.question_options WHERE question_id = _q.id AND value = 'general') THEN
      UPDATE public.question_options
         SET label = 'General',
             order_index = 0,
             metadata = jsonb_set(coalesce(metadata,'{}'::jsonb), '{description}',
               '"Catch up on today''s missing logs and a quick check-in."'::jsonb),
             status = 'active',
             updated_at = now()
       WHERE question_id = _q.id AND value = 'general';
    ELSE
      INSERT INTO public.question_options (question_id, organisation_id, value, label, order_index, metadata, status, source_type, root_id)
      VALUES (_q.id, _q.organisation_id, 'general', 'General', 0,
        jsonb_build_object('description','Catch up on today''s missing logs and a quick check-in.'),
        'active','system_seeded', gen_random_uuid());
    END IF;

    -- custom
    IF EXISTS (SELECT 1 FROM public.question_options WHERE question_id = _q.id AND value = 'custom') THEN
      UPDATE public.question_options
         SET label = 'Custom',
             order_index = 1,
             metadata = jsonb_set(coalesce(metadata,'{}'::jsonb), '{description}',
               '"Your own topic — write what you want asked."'::jsonb),
             status = 'active',
             updated_at = now()
       WHERE question_id = _q.id AND value = 'custom';
    ELSE
      INSERT INTO public.question_options (question_id, organisation_id, value, label, order_index, metadata, status, source_type, root_id)
      VALUES (_q.id, _q.organisation_id, 'custom', 'Custom', 1,
        jsonb_build_object('description','Your own topic — write what you want asked.'),
        'active','system_seeded', gen_random_uuid());
    END IF;

    -- reflection
    IF EXISTS (SELECT 1 FROM public.question_options WHERE question_id = _q.id AND value = 'reflection') THEN
      UPDATE public.question_options
         SET label = 'Reflection',
             order_index = 2,
             metadata = jsonb_set(coalesce(metadata,'{}'::jsonb), '{description}',
               '"End-of-day reflection — what went well, what didn''t, what''s next."'::jsonb),
             status = 'active',
             updated_at = now()
       WHERE question_id = _q.id AND value = 'reflection';
    ELSE
      INSERT INTO public.question_options (question_id, organisation_id, value, label, order_index, metadata, status, source_type, root_id)
      VALUES (_q.id, _q.organisation_id, 'reflection', 'Reflection', 2,
        jsonb_build_object('description','End-of-day reflection — what went well, what didn''t, what''s next.'),
        'active','system_seeded', gen_random_uuid());
    END IF;
  END LOOP;
END $$;