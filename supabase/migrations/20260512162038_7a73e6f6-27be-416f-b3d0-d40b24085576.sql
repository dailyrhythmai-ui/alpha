UPDATE public.analytics_observations SET source_table = 'agent_logs' WHERE source_table = 'support_logs';
UPDATE public.analytics_mappings SET source_table = 'agent_logs' WHERE source_table = 'support_logs';
UPDATE public.agent_question_mappings SET target_table = 'agent_logs' WHERE target_table = 'support_logs';