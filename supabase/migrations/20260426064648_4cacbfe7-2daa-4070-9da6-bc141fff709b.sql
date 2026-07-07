ALTER TABLE public.support_reminder_runs RENAME TO support_routine_runs;

ALTER INDEX IF EXISTS idx_support_reminder_runs_status_scheduled
  RENAME TO idx_support_routine_runs_status_scheduled;

ALTER TRIGGER trg_support_reminder_runs_updated_at ON public.support_routine_runs
  RENAME TO trg_support_routine_runs_updated_at;

ALTER POLICY "Users view own reminder runs" ON public.support_routine_runs
  RENAME TO "Users view own routine runs";