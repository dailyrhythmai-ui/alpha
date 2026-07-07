-- Seed Medi (meditation_agent) per-session keys into progress_daily_v1
-- and register them with the analytics pipeline. Idempotent.

DO $$
DECLARE
  _org_id   uuid := '59975803-052c-43ba-8c39-e2f446510c98';
  _set_id   uuid;
  _q_min    uuid;
  _q_tech   uuid;
  _q_mb     uuid;
  _q_ma     uuid;
  _next_ord int;
BEGIN
  SELECT id INTO _set_id
  FROM public.question_sets
  WHERE organisation_id = _org_id AND key = 'progress_daily_v1' AND status = 'active'
  LIMIT 1;

  -- Helper: upsert each definition, capture its id.
  -- prg_meditation_minutes
  SELECT id INTO _q_min FROM public.question_definitions
  WHERE organisation_id = _org_id AND key = 'prg_meditation_minutes' AND status = 'active' LIMIT 1;
  IF _q_min IS NULL THEN
    _q_min := gen_random_uuid();
    INSERT INTO public.question_definitions
      (id, organisation_id, key, prompt, response_type, version, status, source_type,
       root_id, output_mapping, metadata)
    VALUES (
      _q_min, _org_id, 'prg_meditation_minutes',
      'How many minutes did you meditate?',
      'number', 1, 'active', 'system_seeded', _q_min, '{}'::jsonb,
      '{"context":"meditation","agent_key":"meditation_agent","pillar":"meditation","min":0,"max":240}'::jsonb
    );
  END IF;

  -- prg_meditation_technique
  SELECT id INTO _q_tech FROM public.question_definitions
  WHERE organisation_id = _org_id AND key = 'prg_meditation_technique' AND status = 'active' LIMIT 1;
  IF _q_tech IS NULL THEN
    _q_tech := gen_random_uuid();
    INSERT INTO public.question_definitions
      (id, organisation_id, key, prompt, response_type, version, status, source_type,
       root_id, output_mapping, metadata)
    VALUES (
      _q_tech, _org_id, 'prg_meditation_technique',
      'Which technique did you use?',
      'single_select', 1, 'active', 'system_seeded', _q_tech, '{}'::jsonb,
      '{"context":"meditation","agent_key":"meditation_agent","pillar":"meditation"}'::jsonb
    );
    INSERT INTO public.question_options
      (question_id, value, label, order_index, organisation_id, status, source_type, root_id, metadata)
    SELECT _q_tech, v.value, v.label, v.order_index, _org_id, 'active', 'system_seeded',
           gen_random_uuid(), '{}'::jsonb
    FROM (VALUES
      ('breathwork', 'Breathwork', 0),
      ('body_scan',  'Body scan',  1),
      ('guided',     'Guided',     2),
      ('silent',     'Silent',     3),
      ('movement',   'Movement',   4),
      ('other',      'Other',      5)
    ) AS v(value, label, order_index);
  END IF;

  -- prg_meditation_mood_before
  SELECT id INTO _q_mb FROM public.question_definitions
  WHERE organisation_id = _org_id AND key = 'prg_meditation_mood_before' AND status = 'active' LIMIT 1;
  IF _q_mb IS NULL THEN
    _q_mb := gen_random_uuid();
    INSERT INTO public.question_definitions
      (id, organisation_id, key, prompt, response_type, version, status, source_type,
       root_id, output_mapping, metadata)
    VALUES (
      _q_mb, _org_id, 'prg_meditation_mood_before',
      'How were you feeling before the session?',
      'single_select', 1, 'active', 'system_seeded', _q_mb, '{}'::jsonb,
      '{"context":"meditation","agent_key":"meditation_agent","pillar":"meditation"}'::jsonb
    );
    INSERT INTO public.question_options
      (question_id, value, label, order_index, organisation_id, status, source_type, root_id, metadata)
    SELECT _q_mb, v.value, v.label, v.order_index, _org_id, 'active', 'system_seeded',
           gen_random_uuid(), '{}'::jsonb
    FROM (VALUES ('good','Good',0),('okay','Okay',1),('bad','Bad',2)) AS v(value, label, order_index);
  END IF;

  -- prg_meditation_mood_after
  SELECT id INTO _q_ma FROM public.question_definitions
  WHERE organisation_id = _org_id AND key = 'prg_meditation_mood_after' AND status = 'active' LIMIT 1;
  IF _q_ma IS NULL THEN
    _q_ma := gen_random_uuid();
    INSERT INTO public.question_definitions
      (id, organisation_id, key, prompt, response_type, version, status, source_type,
       root_id, output_mapping, metadata)
    VALUES (
      _q_ma, _org_id, 'prg_meditation_mood_after',
      'How were you feeling after the session?',
      'single_select', 1, 'active', 'system_seeded', _q_ma, '{}'::jsonb,
      '{"context":"meditation","agent_key":"meditation_agent","pillar":"meditation"}'::jsonb
    );
    INSERT INTO public.question_options
      (question_id, value, label, order_index, organisation_id, status, source_type, root_id, metadata)
    SELECT _q_ma, v.value, v.label, v.order_index, _org_id, 'active', 'system_seeded',
           gen_random_uuid(), '{}'::jsonb
    FROM (VALUES ('good','Good',0),('okay','Okay',1),('bad','Bad',2)) AS v(value, label, order_index);
  END IF;

  -- Attach to progress_daily_v1.
  IF _set_id IS NOT NULL THEN
    SELECT COALESCE(MAX(order_index), 0) + 1 INTO _next_ord
    FROM public.question_set_items WHERE question_set_id = _set_id AND status = 'active';

    PERFORM 1; -- noop
    FOR _q_min, _q_tech, _q_mb, _q_ma IN SELECT _q_min, _q_tech, _q_mb, _q_ma LOOP NULL; END LOOP;

    -- Insert each item if missing.
    IF NOT EXISTS (SELECT 1 FROM public.question_set_items
                   WHERE question_set_id = _set_id AND question_id = _q_min AND status = 'active') THEN
      INSERT INTO public.question_set_items
        (id, question_set_id, question_id, order_index, required, organisation_id, status, source_type, root_id)
      VALUES (gen_random_uuid(), _set_id, _q_min, _next_ord, false, _org_id, 'active', 'system_seeded', gen_random_uuid());
      _next_ord := _next_ord + 1;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.question_set_items
                   WHERE question_set_id = _set_id AND question_id = _q_tech AND status = 'active') THEN
      INSERT INTO public.question_set_items
        (id, question_set_id, question_id, order_index, required, organisation_id, status, source_type, root_id)
      VALUES (gen_random_uuid(), _set_id, _q_tech, _next_ord, false, _org_id, 'active', 'system_seeded', gen_random_uuid());
      _next_ord := _next_ord + 1;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.question_set_items
                   WHERE question_set_id = _set_id AND question_id = _q_mb AND status = 'active') THEN
      INSERT INTO public.question_set_items
        (id, question_set_id, question_id, order_index, required, organisation_id, status, source_type, root_id)
      VALUES (gen_random_uuid(), _set_id, _q_mb, _next_ord, false, _org_id, 'active', 'system_seeded', gen_random_uuid());
      _next_ord := _next_ord + 1;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.question_set_items
                   WHERE question_set_id = _set_id AND question_id = _q_ma AND status = 'active') THEN
      INSERT INTO public.question_set_items
        (id, question_set_id, question_id, order_index, required, organisation_id, status, source_type, root_id)
      VALUES (gen_random_uuid(), _set_id, _q_ma, _next_ord, false, _org_id, 'active', 'system_seeded', gen_random_uuid());
      _next_ord := _next_ord + 1;
    END IF;
  END IF;

  -- Analytics mappings.
  IF NOT EXISTS (SELECT 1 FROM public.analytics_mappings
                 WHERE organisation_id = _org_id AND question_set_key = 'progress_daily_v1'
                   AND question_key = 'prg_meditation_minutes' AND status = 'active') THEN
    INSERT INTO public.analytics_mappings
      (organisation_id, source_table, source_domain, agent_key,
       question_set_key, question_key, field,
       analytics_key, analytics_label, canonical_key,
       signal_type, value_type, value_direction,
       scoring_method, scoring_config,
       include_in_trends, include_in_relationships, include_in_insights,
       mapping_version, status, source_type)
    VALUES (
      _org_id, 'progress_logs', 'meditation', 'meditation_agent',
      'progress_daily_v1', 'prg_meditation_minutes', NULL,
      'meditation.minutes', 'Meditation minutes', 'meditation.minutes',
      'volume', 'numeric', 'higher_is_better',
      'identity', '{}'::jsonb,
      true, true, true, 1, 'active', 'system_seeded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.analytics_mappings
                 WHERE organisation_id = _org_id AND question_set_key = 'progress_daily_v1'
                   AND question_key = 'prg_meditation_technique' AND status = 'active') THEN
    INSERT INTO public.analytics_mappings
      (organisation_id, source_table, source_domain, agent_key,
       question_set_key, question_key, field,
       analytics_key, analytics_label, canonical_key,
       signal_type, value_type, value_direction,
       scoring_method, scoring_config,
       include_in_trends, include_in_relationships, include_in_insights,
       mapping_version, status, source_type)
    VALUES (
      _org_id, 'progress_logs', 'meditation', 'meditation_agent',
      'progress_daily_v1', 'prg_meditation_technique', NULL,
      'meditation.technique', 'Meditation technique', 'meditation.technique',
      'category', 'category', NULL,
      'category_passthrough', '{}'::jsonb,
      false, false, true, 1, 'active', 'system_seeded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.analytics_mappings
                 WHERE organisation_id = _org_id AND question_set_key = 'progress_daily_v1'
                   AND question_key = 'prg_meditation_mood_before' AND status = 'active') THEN
    INSERT INTO public.analytics_mappings
      (organisation_id, source_table, source_domain, agent_key,
       question_set_key, question_key, field,
       analytics_key, analytics_label, canonical_key,
       signal_type, value_type, value_direction,
       scoring_method, scoring_config,
       include_in_trends, include_in_relationships, include_in_insights,
       mapping_version, status, source_type)
    VALUES (
      _org_id, 'progress_logs', 'meditation', 'meditation_agent',
      'progress_daily_v1', 'prg_meditation_mood_before', NULL,
      'meditation.mood_before', 'Mood before meditation', 'meditation.mood_before',
      'mood', 'category', 'higher_is_better',
      'category_to_score', '{"map":{"good":1,"okay":0.5,"bad":0}}'::jsonb,
      true, true, true, 1, 'active', 'system_seeded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.analytics_mappings
                 WHERE organisation_id = _org_id AND question_set_key = 'progress_daily_v1'
                   AND question_key = 'prg_meditation_mood_after' AND status = 'active') THEN
    INSERT INTO public.analytics_mappings
      (organisation_id, source_table, source_domain, agent_key,
       question_set_key, question_key, field,
       analytics_key, analytics_label, canonical_key,
       signal_type, value_type, value_direction,
       scoring_method, scoring_config,
       include_in_trends, include_in_relationships, include_in_insights,
       mapping_version, status, source_type)
    VALUES (
      _org_id, 'progress_logs', 'meditation', 'meditation_agent',
      'progress_daily_v1', 'prg_meditation_mood_after', NULL,
      'meditation.mood_after', 'Mood after meditation', 'meditation.mood_after',
      'mood', 'category', 'higher_is_better',
      'category_to_score', '{"map":{"good":1,"okay":0.5,"bad":0}}'::jsonb,
      true, true, true, 1, 'active', 'system_seeded'
    );
  END IF;
END $$;
