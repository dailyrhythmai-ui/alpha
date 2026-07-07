-- 1) Create the wellbeing_derived question set (per active org)
WITH org AS (
  SELECT id FROM public.organisations WHERE status = 'active' LIMIT 1
), qs_ins AS (
  INSERT INTO public.question_sets (
    key, version, name, description, organisation_id, status, source_type, root_id, surface_key, owner_agent_key
  )
  SELECT
    'wellbeing_derived', 1,
    'Derived wellbeing tones',
    'Per-day good/okay/bad tones derived from hydration, nutrition and activity quantities.',
    org.id, 'active', 'system_seeded', gen_random_uuid(),
    'analytics_pipeline', 'wellbeing_agent'
  FROM org
  ON CONFLICT (organisation_id, key, version) DO NOTHING
  RETURNING id, organisation_id
), qs AS (
  SELECT id, organisation_id FROM qs_ins
  UNION ALL
  SELECT qs2.id, qs2.organisation_id FROM public.question_sets qs2
  JOIN org ON qs2.organisation_id = org.id
  WHERE qs2.key = 'wellbeing_derived' AND qs2.version = 1
    AND NOT EXISTS (SELECT 1 FROM qs_ins)
),
-- 2) Insert the three derived tone question_definitions
qd_ins AS (
  INSERT INTO public.question_definitions (
    key, version, prompt, response_type, status, source_type,
    organisation_id, root_id, metadata, output_mapping
  )
  SELECT
    k.key, 1, k.prompt, 'single_select', 'active', 'system_seeded',
    qs.organisation_id, gen_random_uuid(),
    jsonb_build_object('section','Wellness','derived',true,'pillar',k.pillar),
    '{}'::jsonb
  FROM qs
  CROSS JOIN (VALUES
    ('derived_hydration_tone', 'hydration', 'Hydration tone (derived from glasses logged)'),
    ('derived_nutrition_tone', 'nutrition', 'Nutrition tone (derived from kcal vs TDEE)'),
    ('derived_activity_tone',  'activity',  'Activity tone (derived from activity kcal)')
  ) AS k(key, pillar, prompt)
  ON CONFLICT DO NOTHING
  RETURNING id, key, organisation_id
),
qd AS (
  SELECT id, key, organisation_id FROM qd_ins
  UNION ALL
  SELECT id, key, organisation_id
  FROM public.question_definitions
  WHERE key IN ('derived_hydration_tone','derived_nutrition_tone','derived_activity_tone')
    AND version = 1
    AND organisation_id IN (SELECT organisation_id FROM qs)
)
-- 3) Wire them into the question set
INSERT INTO public.question_set_items (
  question_set_id, question_id, order_index, required, organisation_id,
  status, source_type, root_id
)
SELECT
  qs.id, qd.id,
  CASE qd.key
    WHEN 'derived_hydration_tone' THEN 0
    WHEN 'derived_nutrition_tone' THEN 1
    WHEN 'derived_activity_tone'  THEN 2
  END,
  false, qs.organisation_id, 'active', 'system_seeded', gen_random_uuid()
FROM qs
JOIN qd ON qd.organisation_id = qs.organisation_id
ON CONFLICT (question_set_id, question_id) DO NOTHING;

-- 4) Repoint the three derived mappings from agent_daily_metrics to progress_logs.
UPDATE public.analytics_mappings
SET source_table = 'progress_logs',
    source_domain = 'wellbeing',
    updated_at = now()
WHERE question_set_key = 'wellbeing_derived'
  AND question_key IN ('derived_hydration_tone','derived_nutrition_tone','derived_activity_tone');