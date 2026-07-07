
-- 1. Reconcile routine_key across the agent spine
UPDATE public.support_routines SET routine_key = 'daily_check_in' WHERE routine_key = 'daily_checkin';
UPDATE public.support_logs     SET routine_key = 'daily_check_in' WHERE routine_key = 'daily_checkin';
UPDATE public.support_sessions SET routine_key = 'daily_check_in' WHERE routine_key = 'daily_checkin';

-- 2. Update the routine_key inside output_mapping for all onboarding support questions
UPDATE public.question_definitions
   SET output_mapping = jsonb_set(output_mapping, '{routine_key}', '"daily_check_in"'::jsonb)
 WHERE output_mapping->>'routine_key' = 'daily_checkin';

-- 3. Replace the support_type question options with the canonical 3-mode set.
-- The (question_id, value) unique constraint covers all statuses, so we
-- archive the legacy options whose value isn't reused, and update-in-place
-- the row whose value ('custom') we want to keep.
WITH q AS (
  SELECT id FROM public.question_definitions
   WHERE key = 'onb_support_agent_support_type' AND status = 'active'
   LIMIT 1
)
UPDATE public.question_options o
   SET status = 'archived', updated_at = now()
  FROM q
 WHERE o.question_id = q.id
   AND o.value NOT IN ('general', 'tracker', 'custom')
   AND o.status = 'active';

-- Update existing 'custom' option in place (it already exists for this question)
UPDATE public.question_options o
   SET label = 'Custom',
       order_index = 2,
       metadata = jsonb_set(coalesce(o.metadata, '{}'::jsonb), '{description}', '"Your own prompt — write what you want asked."'::jsonb),
       status = 'active',
       updated_at = now()
  FROM public.question_definitions q
 WHERE q.key = 'onb_support_agent_support_type' AND q.status = 'active'
   AND o.question_id = q.id AND o.value = 'custom';

-- Insert any of (general, tracker) that aren't already present
INSERT INTO public.question_options (question_id, organisation_id, value, label, order_index, metadata, status, source_type, root_id)
SELECT q.id, q.organisation_id, v.value, v.label, v.order_index,
       jsonb_build_object('description', v.description),
       'active', 'system_seeded', gen_random_uuid()
  FROM public.question_definitions q
  CROSS JOIN (VALUES
    ('general', 'General',  0, 'Open daily reflection — one short check-in.'),
    ('tracker', 'Tracker',  1, 'Quick check on what you''re tracking (mood, sleep, habits…).')
  ) AS v(value, label, order_index, description)
 WHERE q.key = 'onb_support_agent_support_type' AND q.status = 'active'
   AND NOT EXISTS (
     SELECT 1 FROM public.question_options o2
      WHERE o2.question_id = q.id AND o2.value = v.value
   );
