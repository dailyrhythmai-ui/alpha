-- Add input_types column (what kinds of data the agent accepts)
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS input_types text[] NOT NULL DEFAULT ARRAY['text']::text[];

-- Backfill: any agent currently with channels = ['voice'] is really a voice-input agent
-- Move that signal into input_types, then reset channels to mean "where" (in_app for all current agents)
UPDATE public.agents
SET input_types = CASE
  WHEN 'voice' = ANY(channels) AND 'text' = ANY(channels) THEN ARRAY['voice','text']
  WHEN 'voice' = ANY(channels) THEN ARRAY['voice','text']  -- voice agents also accept typed input in-app
  ELSE ARRAY['text']
END;

UPDATE public.agents
SET channels = ARRAY['in_app']::text[];

-- updated_at trigger using existing public.update_updated_at()
DROP TRIGGER IF EXISTS set_agents_updated_at ON public.agents;
CREATE TRIGGER set_agents_updated_at
  BEFORE UPDATE ON public.agents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();