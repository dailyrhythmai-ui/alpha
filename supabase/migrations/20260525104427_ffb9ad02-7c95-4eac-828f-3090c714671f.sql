-- Phase 2a (revised): deprecate vestigial wellbeing_agent mapping rows.
-- write_wellbeing_answers is a bespoke handler that writes wellbeing ledger
-- tables directly; it does NOT consult agent_question_mappings.
-- These 5 rows have no live consumer and are dead data. Marking deprecated
-- (not deleted) leaves a rollback path during the full bridge retirement.
UPDATE public.agent_question_mappings
   SET status = 'deprecated',
       updated_at = now()
 WHERE agent_key = 'wellbeing_agent'
   AND status = 'active';