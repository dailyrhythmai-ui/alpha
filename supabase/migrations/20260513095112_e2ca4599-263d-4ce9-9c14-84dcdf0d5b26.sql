
CREATE TABLE IF NOT EXISTS public.reflection_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  log_date date NOT NULL,
  text text NOT NULL,
  tone text CHECK (tone IN ('good','okay','bad')),
  confidence numeric,
  classified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reflection_notes_user_date
  ON public.reflection_notes (user_id, log_date DESC);

ALTER TABLE public.reflection_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own reflection notes"
  ON public.reflection_notes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own reflection notes"
  ON public.reflection_notes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own reflection notes"
  ON public.reflection_notes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own reflection notes"
  ON public.reflection_notes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER reflection_notes_set_updated_at
  BEFORE UPDATE ON public.reflection_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
