
-- Migration: collapse the "agent_logs" analytics path into progress_logs.
--
-- After this migration, analytics_observations is fed exclusively from
-- progress_logs. agent_logs becomes pure transcript memory (read by the
-- agent for conversational context, not by the analytics pipeline).
--
-- Steps:
--   1. Create the prg_habit_completion question_definition + its options.
--   2. Add it to the canonical progress_daily_v1 question_set.
--   3. Create an analytics_mapping for it (domain='habit', agent_key='habit_agent').
--   4. Repoint the two agent_question_mappings rows that previously routed
--      sup_habit_completion writes into agent_logs so they now route into
--      progress_logs/prg_habit_completion. This is what makes the writer
--      (write_agent_questions in actions.agent.mapping.ts) start dropping
--      the data into the canonical pillar lane.

DO $$
DECLARE
  _org_id        uuid := '59975803-052c-43ba-8c39-e2f446510c98';
  _qdef_id       uuid := gen_random_uuid();
  _set_id        uuid;
BEGIN
  -- 1. Question definition.
  IF NOT EXISTS (
    SELECT 1 FROM public.question_definitions
    WHERE organisation_id = _org_id AND key = 'prg_habit_completion' AND status = 'active'
  ) THEN
    INSERT INTO public.question_definitions
      (id, organisation_id, key, prompt, response_type, version, status, source_type,
       root_id, output_mapping, metadata)
    VALUES (
      _qdef_id, _org_id, 'prg_habit_completion',
      'Did you complete your habit today?',
      'single_select', 1, 'active', 'system_seeded',
      _qdef_id, '{}'::jsonb,
      '{"context":"habit","agent_key":"habit_agent","pillar":"habit"}'::jsonb
    );

    -- 1b. Options mirror sup_habit_completion.
    INSERT INTO public.question_options
      (question_id, value, label, order_index, organisation_id, status, source_type,
       root_id, metadata)
    SELECT _qdef_id, v.value, v.label, v.order_index, _org_id, 'active', 'system_seeded',
           gen_random_uuid(), '{}'::jsonb
    FROM (VALUES
      ('done',     'Done',     0),
      ('partial',  'Partial',  1),
      ('not_done', 'Not done', 2)
    ) AS v(value, label, order_index);
  ELSE
    SELECT id INTO _qdef_id
    FROM public.question_definitions
    WHERE organisation_id = _org_id AND key = 'prg_habit_completion' AND status = 'active'
    LIMIT 1;
  END IF;

  -- 2. Attach to progress_daily_v1.
  SELECT id INTO _set_id
  FROM public.question_sets
  WHERE organisation_id = _org_id AND key = 'progress_daily_v1' AND status = 'active'
  LIMIT 1;

  IF _set_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.question_set_items
    WHERE question_set_id = _set_id AND question_id = _qdef_id AND status = 'active'
  ) THEN
    INSERT INTO public.question_set_items
      (id, question_set_id, question_id, order_index, required,
       organisation_id, status, source_type, root_id)
    VALUES (
      gen_random_uuid(), _set_id, _qdef_id, 94, false,
      _org_id, 'active', 'system_seeded', gen_random_uuid()
    );
  END IF;

  -- 3. Analytics mapping (categorical → numeric so it joins trends/relationships).
  IF NOT EXISTS (
    SELECT 1 FROM public.analytics_mappings
    WHERE organisation_id = _org_id
      AND question_set_key = 'progress_daily_v1'
      AND question_key = 'prg_habit_completion'
      AND status = 'active'
  ) THEN
    INSERT INTO public.analytics_mappings
      (organisation_id, source_table, source_domain, agent_key,
       question_set_key, question_key, field,
       analytics_key, analytics_label, canonical_key,
       signal_type, value_type, value_direction,
       scoring_method, scoring_config,
       include_in_trends, include_in_relationships, include_in_insights,
       mapping_version, status, source_type)
    VALUES (
      _org_id, 'progress_logs', 'habit', 'habit_agent',
      'progress_daily_v1', 'prg_habit_completion', NULL,
      'habit.completion', 'Habit completion', 'habit.completion',
      'adherence', 'category', 'higher_is_better',
      'category_to_score',
      '{"map":{"done":1,"partial":0.5,"not_done":0}}'::jsonb,
      true, true, true,
      1, 'active', 'system_seeded'
    );
  END IF;

  -- 4. Repoint the two existing agent_question_mappings that previously
  --    routed to agent_logs. After this update the writer in
  --    actions.agent.mapping.ts will drop habit completion answers straight
  --    into progress_logs / prg_habit_completion, which the pipeline
  --    already picks up through the standard progress normalizer.
  UPDATE public.agent_question_mappings
     SET target_table           = 'progress_logs',
         target_question_set_key = 'progress_daily_v1',
         target_question_key     = 'prg_habit_completion',
         analytics_canonical_key = 'habit.completion',
         metadata = metadata || jsonb_build_object(
           'migrated_at', now()::text,
           'previous_target', 'agent_logs'
         ),
         updated_at = now()
   WHERE organisation_id = _org_id
     AND target_table = 'agent_logs'
     AND source_question_key = 'sup_habit_completion';
END $$;
