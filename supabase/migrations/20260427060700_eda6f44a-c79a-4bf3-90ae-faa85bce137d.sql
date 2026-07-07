-- Seed minimal active analytics_mappings for Daily Rhythm so the analytics
-- pipeline can produce observations + results from existing progress_logs.
-- All scoped to org 83e6162d-b9c3-4424-9fd3-7d40397eac85.

INSERT INTO public.analytics_mappings (
  organisation_id, source_domain, source_table,
  question_set_key, question_key, field,
  analytics_key, analytics_label, canonical_key,
  signal_type, value_type, value_direction,
  scoring_method, scoring_config,
  include_in_trends, include_in_relationships, include_in_insights,
  status, source_type, mapping_version
) VALUES
  -- mood_status (single_select: great/good/okay/poor/bad)
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_mood_status','mood_status',
   'mood.status','Mood','wellbeing.mood',
   'self_rating','numeric','higher_is_better',
   'category_to_score',
   '{"map":{"great":5,"good":4,"okay":3,"poor":2,"bad":1},"normalize_to":1}'::jsonb,
   true, true, true,
   'active','system_seeded',1),

  -- hydration_status
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_hydration_status','hydration_status',
   'hydration.status','Hydration','wellbeing.hydration',
   'self_rating','numeric','higher_is_better',
   'category_to_score',
   '{"map":{"great":5,"good":4,"okay":3,"poor":2,"bad":1},"normalize_to":1}'::jsonb,
   true, true, true,
   'active','system_seeded',1),

  -- wake_up_status
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_wake_up_status','wake_up_status',
   'wake_up.status','Wake-up quality','sleep.wake_quality',
   'self_rating','numeric','higher_is_better',
   'category_to_score',
   '{"map":{"great":5,"good":4,"okay":3,"poor":2,"bad":1},"normalize_to":1}'::jsonb,
   true, true, true,
   'active','system_seeded',1),

  -- arrived_work_on_time (boolean)
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_arrived_work_on_time','arrived_work_on_time',
   'work.arrived_on_time','Arrived to work on time','work.punctuality_arrival',
   'adherence','boolean','higher_is_better',
   'boolean_presence','{}'::jsonb,
   true, true, true,
   'active','system_seeded',1),

  -- left_work_on_time (boolean)
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_left_work_on_time','left_work_on_time',
   'work.left_on_time','Left work on time','work.punctuality_departure',
   'adherence','boolean','higher_is_better',
   'boolean_presence','{}'::jsonb,
   true, true, true,
   'active','system_seeded',1),

  -- extra_activity (boolean)
  ('83e6162d-b9c3-4424-9fd3-7d40397eac85','progress','progress_logs',
   'progress_log_v1','prg_extra_activity','extra_activity',
   'activity.extra','Extra activity','wellbeing.activity_extra',
   'adherence','boolean','higher_is_better',
   'boolean_presence','{}'::jsonb,
   true, true, true,
   'active','system_seeded',1);
