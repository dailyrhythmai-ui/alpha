
INSERT INTO public.analytics_mappings (
  organisation_id, question_set_key, question_key, field,
  analytics_key, analytics_label, canonical_key,
  signal_type, value_type, value_direction,
  scoring_method, scoring_config,
  include_in_trends, include_in_relationships, include_in_insights,
  source_table, source_domain, agent_key, status, source_type
)
SELECT
  o.id, 'progress_daily_v1', 'prg_meal_text', NULL,
  'wellness.calories_total', 'Calories eaten', 'wellness.calories_total',
  'count', 'numeric', 'up',
  'ai_estimate_numeric', '{"field":"kcal","target":2100}'::jsonb,
  true, true, true,
  'progress_logs', 'wellbeing', 'wellbeing_agent', 'active', 'system_seeded'
FROM public.organisations o
WHERE o.status = 'active'
ON CONFLICT DO NOTHING;

INSERT INTO public.analytics_mappings (
  organisation_id, question_set_key, question_key, field,
  analytics_key, analytics_label, canonical_key,
  signal_type, value_type, value_direction,
  scoring_method, scoring_config,
  include_in_trends, include_in_relationships, include_in_insights,
  source_table, source_domain, agent_key, status, source_type
)
SELECT
  o.id, 'progress_daily_v1', 'prg_activity_text', NULL,
  'wellness.activity_kcal', 'Activity calories burned', 'wellness.activity_kcal',
  'count', 'numeric', 'up',
  'ai_estimate_numeric', '{"field":"kcal","target":300}'::jsonb,
  true, true, true,
  'progress_logs', 'wellbeing', 'wellbeing_agent', 'active', 'system_seeded'
FROM public.organisations o
WHERE o.status = 'active'
ON CONFLICT DO NOTHING;
