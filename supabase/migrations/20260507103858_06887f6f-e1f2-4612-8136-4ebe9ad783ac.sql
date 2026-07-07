
DO $mig$
DECLARE
  _org uuid := current_organisation_id();
  _set_id uuid;
  _qid uuid;
  _rec record;
  _opt jsonb;
  _opt_id uuid;
  _opt_idx int;
BEGIN
  IF _org IS NULL THEN
    RAISE EXCEPTION 'No active organisation found';
  END IF;

  IF EXISTS (SELECT 1 FROM question_sets WHERE organisation_id=_org AND key='progress_daily_v1' AND status='active') THEN
    RAISE NOTICE 'progress_daily_v1 already seeded for org %, skipping', _org;
    RETURN;
  END IF;

  _set_id := gen_random_uuid();
  INSERT INTO question_sets (id, organisation_id, key, version, name, description, surface_key, owner_agent_key, status, source_type, root_id)
  VALUES (_set_id, _org, 'progress_daily_v1', 1, 'Progress Daily v1', 'Daily progress check-in', 'progress_page', NULL, 'active', 'system_seeded', _set_id);

  FOR _rec IN
    SELECT * FROM (VALUES
      (1,'prg_wake_up_actual','What time did you physically get out of bed?','text','Wake Up',1,1,true,NULL::jsonb,NULL::jsonb),
      (2,'prg_wake_up_status','How did you wake up today?','single_select','Wake Up',1,2,false,'[{"value":"great","label":"Great"},{"value":"okay","label":"Okay"},{"value":"rough","label":"Rough"}]'::jsonb,NULL::jsonb),
      (3,'prg_daily_brief_useful','Did you find the daily brief useful?','boolean','Wake Up',1,3,false,NULL::jsonb,NULL::jsonb),
      (4,'prg_working_today','Are you working today?','boolean','Work',2,1,false,NULL::jsonb,NULL::jsonb),
      (5,'prg_working_from_home','Are you working from home?','boolean','Work',2,2,false,NULL::jsonb,NULL::jsonb),
      (6,'prg_work_style_default','What kind of work?','single_select','Work',2,3,false,'[{"value":"focused","label":"Focused"},{"value":"meetings","label":"Meetings"},{"value":"mixed","label":"Mixed"},{"value":"admin","label":"Admin"}]'::jsonb,NULL::jsonb),
      (7,'prg_commute_on_time','Did you leave home on time?','boolean','Work',2,4,false,NULL::jsonb,NULL::jsonb),
      (8,'prg_departure_time','What time did you leave home?','text','Work',2,5,true,NULL::jsonb,NULL::jsonb),
      (9,'prg_arrived_work_on_time','Did you get to work or start at the time you wanted?','boolean','Work',2,6,false,NULL::jsonb,NULL::jsonb),
      (10,'prg_work_start_actual','What time did you arrive or start work?','text','Work',2,7,true,NULL::jsonb,NULL::jsonb),
      (11,'prg_left_work_on_time','Did you leave or finish work on time?','boolean','Work',2,8,false,NULL::jsonb,NULL::jsonb),
      (12,'prg_left_work_time','What time did you leave or finish work?','text','Work',2,9,true,NULL::jsonb,NULL::jsonb),
      (13,'prg_got_home_on_time','Did you get home at the time you wanted?','boolean','Work',2,10,false,NULL::jsonb,NULL::jsonb),
      (14,'prg_home_arrival_time','What time did you get home?','text','Work',2,11,true,NULL::jsonb,NULL::jsonb),
      (15,'prg_commute_status','How was your commute today?','single_select','Work',2,12,false,'[{"value":"smooth","label":"Smooth"},{"value":"okay","label":"Okay"},{"value":"stressful","label":"Stressful"},{"value":"na","label":"N/A"}]'::jsonb,NULL::jsonb),
      (16,'prg_outdoor_feeling','If you went outside, how did the temperature feel?','single_select','Wellness',3,1,false,'[{"value":"cold","label":"Cold"},{"value":"cool","label":"Cool"},{"value":"just_right","label":"Just right"},{"value":"warm","label":"Warm"},{"value":"hot","label":"Hot"}]'::jsonb,NULL::jsonb),
      (17,'prg_hydration_status','How did your hydration feel?','single_select','Wellness',3,2,false,'[{"value":"good","label":"Good"},{"value":"okay","label":"Okay"},{"value":"bad","label":"Bad"}]'::jsonb,NULL::jsonb),
      (18,'prg_nutrition_status','How did your nutrition feel today?','single_select','Wellness',3,3,false,'[{"value":"good","label":"Good"},{"value":"okay","label":"Okay"},{"value":"bad","label":"Bad"}]'::jsonb,NULL::jsonb),
      (19,'prg_activity_status','How did your activity feel today?','single_select','Wellness',3,4,false,'[{"value":"good","label":"Good"},{"value":"okay","label":"Okay"},{"value":"bad","label":"Bad"}]'::jsonb,NULL::jsonb),
      (20,'prg_extra_activity','Any extra activity compared with your daily routine?','boolean','Wellness',3,5,false,NULL::jsonb,NULL::jsonb),
      (21,'prg_extra_activity_detail','What extra activity did you do?','text','Wellness',3,6,false,NULL::jsonb,'{"op":"eq","field":"prg_extra_activity","value":true}'::jsonb),
      (22,'prg_mood_status','How are you feeling today?','single_select','Wellness',3,7,false,'[{"value":"good","label":"Good"},{"value":"okay","label":"Okay"},{"value":"bad","label":"Bad"}]'::jsonb,NULL::jsonb),
      (23,'prg_mood_tags','Select any that apply','multi_select','Wellness',3,8,false,'[{"value":"calm","label":"Calm"},{"value":"tired","label":"Tired"},{"value":"anxious","label":"Anxious"},{"value":"happy","label":"Happy"},{"value":"focused","label":"Focused"},{"value":"low","label":"Low"},{"value":"energised","label":"Energised"}]'::jsonb,NULL::jsonb),
      (24,'prg_wind_down_on_time','Did you have time to wind down?','boolean','Wind Down',4,1,false,NULL::jsonb,NULL::jsonb),
      (25,'prg_wind_down_actual','What time did you start winding down?','text','Wind Down',4,2,true,NULL::jsonb,NULL::jsonb),
      (26,'prg_sleep_status','How did you sleep last night?','single_select','Sleep',5,1,false,'[{"value":"good","label":"Good"},{"value":"okay","label":"Okay"},{"value":"bad","label":"Bad"}]'::jsonb,NULL::jsonb),
      (27,'prg_sleep_actual','What time did you actually fall asleep last night?','text','Sleep',5,2,true,NULL::jsonb,NULL::jsonb),
      (28,'prg_reflection_summary','How was your day?','long_text','Reflection',6,1,false,NULL::jsonb,NULL::jsonb)
    ) AS t(idx, qkey, prompt, rtype, section, sec_ord, q_ord, is_time, opts, vis)
  LOOP
    _qid := gen_random_uuid();
    INSERT INTO question_definitions (id, organisation_id, key, prompt, response_type, metadata, output_mapping, status, source_type, version, root_id)
    VALUES (
      _qid, _org, _rec.qkey, _rec.prompt, _rec.rtype,
      jsonb_strip_nulls(jsonb_build_object(
        'section', _rec.section,
        'section_order', _rec.sec_ord,
        'question_order', _rec.q_ord,
        'format', CASE WHEN _rec.is_time THEN 'time' ELSE NULL END,
        'visible_when', _rec.vis
      )),
      '{}'::jsonb, 'active', 'system_seeded', 1, _qid
    );

    INSERT INTO question_set_items (id, organisation_id, question_set_id, question_id, order_index, required, status, source_type, root_id)
    VALUES (gen_random_uuid(), _org, _set_id, _qid, _rec.idx, false, 'active', 'system_seeded', gen_random_uuid())
    RETURNING id INTO _opt_id;
    -- fix root_id self-ref
    UPDATE question_set_items SET root_id = id WHERE id = _opt_id;

    IF _rec.opts IS NOT NULL THEN
      _opt_idx := 0;
      FOR _opt IN SELECT * FROM jsonb_array_elements(_rec.opts) LOOP
        _opt_id := gen_random_uuid();
        INSERT INTO question_options (id, organisation_id, question_id, value, label, order_index, metadata, status, source_type, root_id)
        VALUES (_opt_id, _org, _qid, _opt->>'value', _opt->>'label', _opt_idx, '{}'::jsonb, 'active', 'system_seeded', _opt_id);
        _opt_idx := _opt_idx + 1;
      END LOOP;
    END IF;
  END LOOP;
END $mig$;
