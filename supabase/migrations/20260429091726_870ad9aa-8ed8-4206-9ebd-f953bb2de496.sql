DO $$
DECLARE
  _org uuid;
  _ms uuid; _ma uuid; _me uuid; _mt uuid;
BEGIN
  FOR _org IN SELECT id FROM public.organisations WHERE status='active'
  LOOP
    PERFORM public.purge_agent_for_org(_org, 'support_agent');

    DELETE FROM public.progress_logs
     WHERE organisation_id = _org
       AND (source = 'support_agent' OR metadata ? 'via_sup');

    INSERT INTO public.question_sets (organisation_id, key, name, description, version, surface_key, owner_agent_key, status, source_type, root_id)
    VALUES
      (_org, 'support_morning_v1',   'Support — Morning',   'Time-windowed morning support check-in',   1, 'support_page', 'support_agent', 'active', 'system_seeded', gen_random_uuid()),
      (_org, 'support_afternoon_v1', 'Support — Afternoon', 'Time-windowed afternoon support check-in', 1, 'support_page', 'support_agent', 'active', 'system_seeded', gen_random_uuid()),
      (_org, 'support_evening_v1',   'Support — Evening',   'Time-windowed evening support check-in',   1, 'support_page', 'support_agent', 'active', 'system_seeded', gen_random_uuid()),
      (_org, 'support_tail_v1',      'Support — Tail',      'Shared tail: on-track, mood, reflection',  1, 'support_page', 'support_agent', 'active', 'system_seeded', gen_random_uuid());

    UPDATE public.question_sets SET root_id = id
     WHERE organisation_id = _org AND owner_agent_key='support_agent';

    SELECT id INTO _ms FROM public.question_sets WHERE organisation_id=_org AND key='support_morning_v1';
    SELECT id INTO _ma FROM public.question_sets WHERE organisation_id=_org AND key='support_afternoon_v1';
    SELECT id INTO _me FROM public.question_sets WHERE organisation_id=_org AND key='support_evening_v1';
    SELECT id INTO _mt FROM public.question_sets WHERE organisation_id=_org AND key='support_tail_v1';

    INSERT INTO public.question_set_items (organisation_id, question_set_id, question_id, order_index, required, status, source_type, root_id)
    SELECT _org, item.set_id, qd.id, item.order_index, false, 'active', 'system_seeded', gen_random_uuid()
    FROM (VALUES
      (_ms, 'sup_sleep_status'::text,          0),
      (_ms, 'sup_wake_up_status',        1),
      (_ma, 'sup_working_today',         0),
      (_ma, 'sup_working_from_home',     1),
      (_ma, 'sup_arrived_work_on_time',  2),
      (_ma, 'sup_hydration_status',      3),
      (_ma, 'sup_nutrition_status',      4),
      (_ma, 'sup_activity_status',       5),
      (_me, 'sup_wind_down_on_time',     0),
      (_mt, 'sup_on_track',              0),
      (_mt, 'sup_mood_status',           1),
      (_mt, 'sup_reflection_summary',    2)
    ) AS item(set_id, qkey, order_index)
    JOIN public.question_definitions qd
      ON qd.organisation_id = _org AND qd.key = item.qkey AND qd.status='active';

    UPDATE public.question_set_items SET root_id = id
     WHERE organisation_id = _org
       AND question_set_id IN (_ms, _ma, _me, _mt);

    INSERT INTO public.support_question_mappings
      (organisation_id, agent_key, source_question_set_key, source_question_key, target_table, target_question_set_key, target_question_key, status, source_type)
    VALUES
      (_org, 'support_agent', 'support_morning_v1',   'sup_sleep_status',         'progress_logs', 'progress_log_v1', 'prg_sleep_status',         'active', 'system_seeded'),
      (_org, 'support_agent', 'support_morning_v1',   'sup_wake_up_status',       'progress_logs', 'progress_log_v1', 'prg_wake_up_status',       'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_working_today',        'progress_logs', 'progress_log_v1', 'prg_working_today',        'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_working_from_home',    'progress_logs', 'progress_log_v1', 'prg_working_from_home',    'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_arrived_work_on_time', 'progress_logs', 'progress_log_v1', 'prg_arrived_work_on_time', 'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_hydration_status',     'progress_logs', 'progress_log_v1', 'prg_hydration_status',     'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_nutrition_status',     'progress_logs', 'progress_log_v1', 'prg_nutrition_status',     'active', 'system_seeded'),
      (_org, 'support_agent', 'support_afternoon_v1', 'sup_activity_status',      'progress_logs', 'progress_log_v1', 'prg_activity_status',      'active', 'system_seeded'),
      (_org, 'support_agent', 'support_evening_v1',   'sup_wind_down_on_time',    'progress_logs', 'progress_log_v1', 'prg_wind_down_on_time',    'active', 'system_seeded'),
      (_org, 'support_agent', 'support_tail_v1',      'sup_mood_status',          'progress_logs', 'progress_log_v1', 'prg_mood_status',          'active', 'system_seeded'),
      (_org, 'support_agent', 'support_tail_v1',      'sup_reflection_summary',   'progress_logs', 'progress_log_v1', 'prg_reflection_summary',   'active', 'system_seeded'),
      (_org, 'support_agent', 'support_tail_v1',      'sup_on_track',             'support_logs',  NULL,                NULL,                       'active', 'system_seeded');
  END LOOP;
END $$;