-- Add a "custom prompt" question shown only when the user picks support_type=custom.
-- Persists into support_routines.support_prompt so the agent has something
-- meaningful to read on day 1 instead of the generic per-type fallback.

DO $$
DECLARE
  v_org_id uuid := '83e6162d-b9c3-4424-9fd3-7d40397eac85';
  v_set_id uuid := '88b00009-7158-4d0a-8d8e-00f168aa9082';
  v_qid uuid;
BEGIN
  -- Skip if it already exists (idempotent re-run)
  IF EXISTS (
    SELECT 1 FROM public.question_definitions
    WHERE key = 'onb_support_agent_custom_prompt' AND status = 'active'
  ) THEN
    RETURN;
  END IF;

  v_qid := gen_random_uuid();

  INSERT INTO public.question_definitions (
    id, root_id, organisation_id, key, prompt, response_type, status, source_type,
    version, metadata, output_mapping
  ) VALUES (
    v_qid, v_qid, v_org_id,
    'onb_support_agent_custom_prompt',
    'What would you like your daily check-in to focus on?',
    'long_text',
    'active',
    'system_seeded',
    1,
    jsonb_build_object(
      'section', 'Support Agent',
      'subtitle', 'A short sentence the agent will use to frame each check-in.',
      'placeholder', 'e.g. Help me stay calm and check in on hydration and movement.',
      'visible_when', jsonb_build_object(
        'all', jsonb_build_array(
          jsonb_build_object('op', 'eq', 'field', 'onb_support_agent_enabled', 'value', true),
          jsonb_build_object('op', 'eq', 'field', 'onb_support_agent_support_type', 'value', 'custom')
        )
      )
    ),
    jsonb_build_object(
      'field', 'support_prompt',
      'target', 'support_routines',
      'agent_key', 'support_agent',
      'routine_key', 'daily_check_in'
    )
  );

  INSERT INTO public.question_set_items (
    id, root_id, organisation_id, question_set_id, question_id,
    order_index, required, status, source_type
  ) VALUES (
    gen_random_uuid(), gen_random_uuid(), v_org_id, v_set_id, v_qid,
    17, false, 'active', 'system_seeded'
  );
END $$;