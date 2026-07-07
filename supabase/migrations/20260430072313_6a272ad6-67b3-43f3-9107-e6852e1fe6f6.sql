-- 1. Archive seeded onboarding question_set_items
UPDATE public.question_set_items qsi
   SET status = 'archived', updated_at = now()
  FROM public.question_sets qs
 WHERE qsi.question_set_id = qs.id
   AND qs.key = 'onboarding_core_v1'
   AND qsi.status = 'active';

-- 2. Archive question_definitions referenced by that set
UPDATE public.question_definitions qd
   SET status = 'archived', updated_at = now()
 WHERE qd.status = 'active'
   AND qd.id IN (
     SELECT DISTINCT qsi.question_id
       FROM public.question_set_items qsi
       JOIN public.question_sets qs ON qs.id = qsi.question_set_id
      WHERE qs.key = 'onboarding_core_v1'
   );

-- 3. Archive the question_set itself
UPDATE public.question_sets
   SET status = 'archived', updated_at = now()
 WHERE key = 'onboarding_core_v1'
   AND status = 'active';

-- 4. Idempotent guard: ensure every agent has an elevenlabs provider slot
INSERT INTO public.agent_provider_links (agent_id, agent_key, provider, status)
SELECT a.id, a.key, 'elevenlabs', 'active'
  FROM public.agents a
 WHERE a.key IN ('analytics_agent','feedback_agent','main_agent','support_agent','onboarding_agent')
   AND NOT EXISTS (
     SELECT 1 FROM public.agent_provider_links l
      WHERE l.agent_key = a.key AND l.provider = 'elevenlabs'
   );