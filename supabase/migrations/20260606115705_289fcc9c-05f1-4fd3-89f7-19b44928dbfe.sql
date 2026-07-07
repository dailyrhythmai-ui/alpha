INSERT INTO public.analytics_mappings (
  organisation_id,
  question_set_key,
  question_key,
  field,
  analytics_key,
  analytics_label,
  canonical_key,
  signal_type,
  value_type,
  scoring_method,
  scoring_config,
  source_domain,
  agent_key,
  include_in_trends,
  include_in_relationships,
  include_in_insights,
  status,
  source_type,
  mapping_version
)
SELECT
  o.id,
  'progress_daily_v1',
  'prg_reflection_summary',
  NULL,
  'reflection.snippet',
  'Reflection note',
  'reflection.snippet',
  'text',
  'text',
  'passthrough_text',
  '{"max": 240}'::jsonb,
  'wellbeing',
  'wellbeing_agent',
  false,
  false,
  true,
  'active',
  'system_seeded',
  1
FROM public.organisations o
WHERE NOT EXISTS (
  SELECT 1 FROM public.analytics_mappings m
  WHERE m.organisation_id = o.id
    AND m.question_set_key = 'progress_daily_v1'
    AND m.question_key = 'prg_reflection_summary'
    AND m.canonical_key = 'reflection.snippet'
);