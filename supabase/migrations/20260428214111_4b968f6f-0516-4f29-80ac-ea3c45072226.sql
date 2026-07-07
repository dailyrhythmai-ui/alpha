update public.agent_provider_links
set external_agent_id = 'agent_6101kqayjh8ee1qr7rykbej986jx',
    updated_at = now()
where agent_key = 'analytics_agent'
  and provider  = 'elevenlabs';