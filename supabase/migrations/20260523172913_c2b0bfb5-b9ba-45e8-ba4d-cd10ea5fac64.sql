-- agent_facts: read-only view over progress_logs for rows the agents wrote or derived.
-- Lets callers query "agent-produced facts" as if it were a separate table,
-- without splitting the underlying ledger.
CREATE OR REPLACE VIEW public.agent_facts
WITH (security_invoker = true) AS
SELECT *
FROM public.progress_logs
WHERE source IN ('agent', 'derived');

COMMENT ON VIEW public.agent_facts IS
  'Read-only view of progress_logs filtered to agent-written (source=agent) and pipeline-derived (source=derived) rows. RLS applies via security_invoker. progress_logs remains the single source of truth.';