-- 1. Re-tag mappings by canonical-key prefix.
UPDATE public.analytics_mappings
SET agent_key = 'meditation_agent', source_domain = 'meditation', updated_at = now()
WHERE status = 'active'
  AND (canonical_key LIKE 'wind_down.%' OR canonical_key LIKE 'sleep.%'
       OR canonical_key LIKE 'meditation.%' OR canonical_key LIKE 'breathing.%')
  AND (source_domain IS DISTINCT FROM 'meditation' OR agent_key IS DISTINCT FROM 'meditation_agent');

UPDATE public.analytics_mappings
SET agent_key = 'wake_up_agent', source_domain = 'wake_up', updated_at = now()
WHERE status = 'active'
  AND (canonical_key LIKE 'wake_up.%' OR canonical_key LIKE 'snooze.%')
  AND (source_domain IS DISTINCT FROM 'wake_up' OR agent_key IS DISTINCT FROM 'wake_up_agent');

UPDATE public.analytics_mappings
SET agent_key = 'wellbeing_agent', source_domain = 'wellbeing', updated_at = now()
WHERE status = 'active'
  AND (canonical_key LIKE 'wellbeing.%' OR canonical_key LIKE 'wellness.%')
  AND (source_domain IS DISTINCT FROM 'wellbeing' OR agent_key IS DISTINCT FROM 'wellbeing_agent');

UPDATE public.analytics_mappings
SET agent_key = 'habit_agent', source_domain = 'habit', updated_at = now()
WHERE status = 'active'
  AND canonical_key LIKE 'habit.%'
  AND (source_domain IS DISTINCT FROM 'habit' OR agent_key IS DISTINCT FROM 'habit_agent');

-- 2. Purge stale analytics for every mapping that was just re-tagged so the
--    pipeline regenerates them under the new (source_domain, agent_key).
DO $$
DECLARE _m record;
BEGIN
  FOR _m IN
    SELECT id FROM public.analytics_mappings
    WHERE status = 'active' AND agent_key IS NOT NULL
  LOOP
    PERFORM public.purge_analytics_for_mapping(_m.id);
  END LOOP;
END $$;