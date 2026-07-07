-- Add Roxy experimental agent
INSERT INTO public.agents (key, name, role, agent_type, orb_variant, tagline, description, status, is_active)
VALUES (
  'roxy_agent',
  'roxy',
  'experimental',
  'experimental',
  'blue-red',
  'Experimental',
  'Experimental agent — early access.',
  'active',
  true
);

INSERT INTO public.agent_provider_links (agent_id, agent_key, provider, external_agent_id, status)
SELECT id, 'roxy_agent', 'elevenlabs', 'agent_7301kn1phy70f15agjj2y57f56gx', 'active'
FROM public.agents WHERE key = 'roxy_agent';