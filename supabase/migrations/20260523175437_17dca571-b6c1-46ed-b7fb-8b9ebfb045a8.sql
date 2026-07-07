-- 1. Backfill voice rows → agent + metadata.channel='voice'
UPDATE public.progress_logs
   SET source = 'agent',
       metadata = COALESCE(metadata, '{}'::jsonb)
                  || jsonb_build_object('channel', 'voice')
 WHERE source = 'voice';

-- 2. Backfill main_agent rows → agent + metadata.agent_key='main_agent'
UPDATE public.progress_logs
   SET source = 'agent',
       metadata = COALESCE(metadata, '{}'::jsonb)
                  || jsonb_build_object('agent_key', 'main_agent')
 WHERE source = 'main_agent';

-- 3. Any other non-canonical values → agent (defensive)
UPDATE public.progress_logs
   SET source = 'agent'
 WHERE source NOT IN ('manual', 'agent', 'derived');

-- 4. Lock the enum at the DB layer
ALTER TABLE public.progress_logs
  DROP CONSTRAINT IF EXISTS progress_logs_source_check;

ALTER TABLE public.progress_logs
  ADD CONSTRAINT progress_logs_source_check
  CHECK (source IN ('manual', 'agent', 'derived'));