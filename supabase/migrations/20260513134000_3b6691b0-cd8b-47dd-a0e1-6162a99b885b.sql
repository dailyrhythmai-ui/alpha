-- 1. Activate (or create) the Habit agent identity row.
INSERT INTO public.agents
  (key, name, role, status, agent_type, is_active, persona_summary, tagline, description, orb_variant, tier)
VALUES
  ('habit_agent', 'Habit', 'habit', 'active', 'domain', true,
   'Patient, encouraging habit coach',
   'Build better habits, one day at a time',
   'Helps you pick, commit to and check in on a single habit.',
   'gold', 'free')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  status = 'active',
  agent_type = EXCLUDED.agent_type,
  is_active = true,
  persona_summary = EXCLUDED.persona_summary,
  tagline = EXCLUDED.tagline,
  description = EXCLUDED.description,
  orb_variant = EXCLUDED.orb_variant,
  tier = EXCLUDED.tier,
  updated_at = now();

-- 2. Add a habit_page feature surface for every active organisation
--    (mirrors how wake_page and meditation_page are seeded).
INSERT INTO public.feature_surfaces (organisation_id, surface_key, status)
SELECT id, 'habit_page', 'active'
FROM public.organisations
WHERE status = 'active'
ON CONFLICT (organisation_id, surface_key) DO UPDATE SET status = 'active';

-- 3. Add a habit_agent question mapping mirroring the existing
--    support_agent mapping for sup_habit_completion. Keeping both means:
--      * Progress card (writes via the app surface as support_agent) → still works.
--      * Voice habit_agent (writes via its own surface) → routes the answer
--        into the same agent_logs row.
INSERT INTO public.agent_question_mappings (
  organisation_id,
  agent_key,
  source_question_set_key,
  source_question_key,
  target_table,
  target_question_set_key,
  target_question_key,
  analytics_canonical_key,
  status,
  source_type,
  metadata
)
SELECT
  organisation_id,
  'habit_agent',
  source_question_set_key,
  source_question_key,
  target_table,
  target_question_set_key,
  target_question_key,
  analytics_canonical_key,
  'active',
  'system_seeded',
  jsonb_build_object('reason', 'mirrors support_agent mapping for habit_agent voice writes')
FROM public.agent_question_mappings
WHERE agent_key = 'support_agent'
  AND source_question_set_key = 'sup_habit_tracker_v1'
  AND source_question_key = 'sup_habit_completion'
  AND status = 'active'
ON CONFLICT (organisation_id, agent_key, source_question_set_key, source_question_key)
WHERE status = 'active'
DO NOTHING;