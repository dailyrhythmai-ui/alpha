-- Add three "derived" analytics_mappings rows per organisation so the
-- wellbeing engine can emit good/okay/bad tones for hydration, nutrition
-- and activity from cached daily metrics (agent_daily_metrics) when the
-- user has not explicitly logged a status that day.
INSERT INTO public.analytics_mappings (
  organisation_id, agent_key, question_set_key, question_key, field,
  analytics_key, analytics_label, canonical_key,
  signal_type, value_type, value_direction,
  scoring_method, scoring_config,
  source_domain, source_table, source_type, status,
  include_in_trends, include_in_relationships, include_in_insights,
  mapping_version
)
SELECT
  o.id,
  'wellbeing_agent',
  'wellbeing_derived',
  pillar.qkey,
  NULL,
  pillar.canonical,
  pillar.label,
  pillar.canonical,
  'self_rating',
  'category',
  'positive',
  'passthrough_category',
  '{}'::jsonb,
  'wellbeing',
  'agent_daily_metrics',
  'system_seeded',
  'active',
  true,
  true,
  true,
  1
FROM public.organisations o
CROSS JOIN (VALUES
  ('derived_hydration_tone', 'wellness.hydration', 'Hydration'),
  ('derived_nutrition_tone', 'wellness.nutrition', 'Nutrition'),
  ('derived_activity_tone',  'wellness.activity',  'Activity')
) AS pillar(qkey, canonical, label)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.analytics_mappings m
  WHERE m.organisation_id = o.id
    AND m.question_set_key = 'wellbeing_derived'
    AND m.question_key = pillar.qkey
    AND m.source_table = 'agent_daily_metrics'
);