-- Wire ElevenLabs external_agent_id values for the platform agents.
-- Mirrors the pattern used in the multi-tenant reference template.

UPDATE public.agent_provider_links
SET external_agent_id = 'agent_7301kpx4663ce0eb1fs2266rkm73',
    updated_at = now()
WHERE agent_key = 'main_agent'
  AND provider = 'elevenlabs';

UPDATE public.agent_provider_links
SET external_agent_id = 'agent_2701kq45c5bwfybrn70c10t9cw3d',
    updated_at = now()
WHERE agent_key = 'support_agent'
  AND provider = 'elevenlabs';
