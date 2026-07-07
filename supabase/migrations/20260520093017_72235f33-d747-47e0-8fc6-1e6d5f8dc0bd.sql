alter table public.agent_provider_links
  add column if not exists text_external_agent_id text;

update public.agent_provider_links
   set external_agent_id      = 'agent_7301kpx4663ce0eb1fs2266rkm73',
       text_external_agent_id = 'agent_8301ks291zgcfq9tdagbyra1mbv8'
 where provider  = 'elevenlabs'
   and agent_key = 'main_agent'
   and organisation_id is null;