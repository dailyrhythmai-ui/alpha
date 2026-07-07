DROP VIEW IF EXISTS public.analytics_cross_domain_relationships;

CREATE VIEW public.analytics_cross_domain_relationships
WITH (security_invoker = true) AS
SELECT *
FROM public.analytics_results
WHERE result_type = 'relationship'
  AND relationship_scope = 'cross_domain'
  AND status = 'active';