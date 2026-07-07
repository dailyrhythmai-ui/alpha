-- 1. Enable missing feature surfaces for every active organisation
INSERT INTO public.feature_surfaces (organisation_id, surface_key, status)
SELECT o.id, s.surface_key, 'active'
FROM public.organisations o
CROSS JOIN (VALUES ('progress_page'), ('support_page')) AS s(surface_key)
WHERE o.status = 'active'
ON CONFLICT DO NOTHING;

-- 2. Wipe all per-user template data (preserves schema, agents, question sets, surfaces, auth users)
DELETE FROM public.analytics_insights;
DELETE FROM public.analytics_results;
DELETE FROM public.analytics_observations;
DELETE FROM public.agent_tool_calls;
DELETE FROM public.support_logs;
DELETE FROM public.support_routine_runs;
DELETE FROM public.support_sessions;
DELETE FROM public.support_routines;
DELETE FROM public.progress_logs;
DELETE FROM public.user_feedback;
DELETE FROM public.user_preferences;
DELETE FROM public.audit_log;