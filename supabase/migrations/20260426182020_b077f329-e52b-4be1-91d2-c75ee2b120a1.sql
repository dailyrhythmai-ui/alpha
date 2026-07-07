-- 1. Backfill agent_type and make NOT NULL
UPDATE public.agents
SET agent_type = CASE
  WHEN key = 'onboarding_agent' OR role = 'onboarding' THEN 'onboarding'
  ELSE 'support'
END
WHERE agent_type IS NULL;

ALTER TABLE public.agents
  ALTER COLUMN agent_type SET NOT NULL;

-- 2. Backfill agent_runtime_configs.config_json with mode/channels/tools/input_types
UPDATE public.agent_runtime_configs rc
SET config_json = COALESCE(rc.config_json, '{}'::jsonb)
  || jsonb_build_object(
    'mode', a.mode,
    'channels', to_jsonb(a.channels),
    'tools', a.tools,
    'input_types', to_jsonb(a.input_types)
  ),
  updated_at = now()
FROM public.agents a
WHERE rc.agent_key = a.key;

-- 3. Replace unique indexes on agent_provider_links with split partial indexes
DO $$
DECLARE
  idx_name text;
BEGIN
  FOR idx_name IN
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'agent_provider_links'
      AND indexname <> 'agent_provider_links_pkey'
      AND indexdef ILIKE '%UNIQUE%'
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS public.%I', idx_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS agent_provider_links_global_uniq
  ON public.agent_provider_links (agent_key, provider)
  WHERE organisation_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS agent_provider_links_org_uniq
  ON public.agent_provider_links (agent_key, provider, organisation_id)
  WHERE organisation_id IS NOT NULL;

-- 4. Replace unique indexes on agent_runtime_configs with split partial indexes
DO $$
DECLARE
  idx_name text;
BEGIN
  FOR idx_name IN
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'agent_runtime_configs'
      AND indexname <> 'agent_runtime_configs_pkey'
      AND indexdef ILIKE '%UNIQUE%'
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS public.%I', idx_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS agent_runtime_configs_global_uniq
  ON public.agent_runtime_configs (agent_key, runtime_key)
  WHERE organisation_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS agent_runtime_configs_org_uniq
  ON public.agent_runtime_configs (agent_key, runtime_key, organisation_id)
  WHERE organisation_id IS NOT NULL;