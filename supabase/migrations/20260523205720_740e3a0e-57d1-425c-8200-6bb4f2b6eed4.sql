UPDATE public.agent_question_mappings
SET status = 'archived', updated_at = now()
WHERE source_question_key = 'sup_habit_completion'
  AND target_question_key = 'prg_habit_completion'
  AND status = 'active';