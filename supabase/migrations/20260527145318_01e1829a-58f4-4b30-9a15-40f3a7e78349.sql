-- 1. Create canonical numeric question_definitions: prg_meal_kcal & prg_activity_kcal
INSERT INTO public.question_definitions
  (id, organisation_id, key, prompt, response_type, version, source_type, status, metadata, output_mapping, root_id)
SELECT
  gen_random_uuid(),
  '59975803-052c-43ba-8c39-e2f446510c98'::uuid,
  'prg_meal_kcal',
  'How many calories did you eat today?',
  'number',
  1,
  'system_seeded',
  'active',
  jsonb_build_object('section','Wellness','section_order',3,'question_order',92,'min',0,'max',10000,'step',10,'unit','kcal'),
  '{}'::jsonb,
  gen_random_uuid()
WHERE NOT EXISTS (
  SELECT 1 FROM public.question_definitions WHERE key='prg_meal_kcal' AND organisation_id='59975803-052c-43ba-8c39-e2f446510c98'::uuid AND status='active'
);
-- Self-reference root_id to its own id
UPDATE public.question_definitions SET root_id = id WHERE key='prg_meal_kcal' AND root_id <> id;

INSERT INTO public.question_definitions
  (id, organisation_id, key, prompt, response_type, version, source_type, status, metadata, output_mapping, root_id)
SELECT
  gen_random_uuid(),
  '59975803-052c-43ba-8c39-e2f446510c98'::uuid,
  'prg_activity_kcal',
  'How many calories did you burn through activity today?',
  'number',
  1,
  'system_seeded',
  'active',
  jsonb_build_object('section','Wellness','section_order',3,'question_order',93,'min',0,'max',10000,'step',10,'unit','kcal'),
  '{}'::jsonb,
  gen_random_uuid()
WHERE NOT EXISTS (
  SELECT 1 FROM public.question_definitions WHERE key='prg_activity_kcal' AND organisation_id='59975803-052c-43ba-8c39-e2f446510c98'::uuid AND status='active'
);
UPDATE public.question_definitions SET root_id = id WHERE key='prg_activity_kcal' AND root_id <> id;

-- 2. Repoint question_set_items from prg_wellbeing_* question_definitions to canonical ones
UPDATE public.question_set_items qsi
   SET question_id = (SELECT id FROM public.question_definitions WHERE key='prg_water_glasses' AND status='active' LIMIT 1),
       updated_at = now()
 WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key='prg_wellbeing_water_glasses');

UPDATE public.question_set_items qsi
   SET question_id = (SELECT id FROM public.question_definitions WHERE key='prg_meal_kcal' AND status='active' LIMIT 1),
       updated_at = now()
 WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key='prg_wellbeing_food_kcal');

UPDATE public.question_set_items qsi
   SET question_id = (SELECT id FROM public.question_definitions WHERE key='prg_activity_kcal' AND status='active' LIMIT 1),
       updated_at = now()
 WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key='prg_wellbeing_activity_kcal');

UPDATE public.question_set_items qsi
   SET question_id = (SELECT id FROM public.question_definitions WHERE key='prg_mood_status' AND status='active' LIMIT 1),
       updated_at = now()
 WHERE question_id IN (SELECT id FROM public.question_definitions WHERE key='prg_wellbeing_mood');

-- 3. Repoint analytics_mappings to canonical question keys
UPDATE public.analytics_mappings SET question_key='prg_water_glasses', updated_at=now() WHERE question_key='prg_wellbeing_water_glasses';
UPDATE public.analytics_mappings SET question_key='prg_meal_kcal',     updated_at=now() WHERE question_key='prg_wellbeing_food_kcal';
UPDATE public.analytics_mappings SET question_key='prg_activity_kcal', updated_at=now() WHERE question_key='prg_wellbeing_activity_kcal';
UPDATE public.analytics_mappings SET question_key='prg_mood_status',   updated_at=now() WHERE question_key='prg_wellbeing_mood';

-- 4. Archive the retired question_definitions
UPDATE public.question_definitions
   SET status='archived', updated_at=now()
 WHERE key LIKE 'prg_wellbeing_%';
