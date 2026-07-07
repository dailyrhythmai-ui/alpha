CREATE TABLE public.user_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organisation_id uuid NOT NULL,
  category text,
  body text NOT NULL,
  sentiment text NOT NULL DEFAULT 'neutral' CHECK (sentiment IN ('positive','neutral','negative')),
  source text NOT NULL DEFAULT 'text' CHECK (source IN ('voice','text')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own feedback"
  ON public.user_feedback FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE POLICY "Users can create their own feedback"
  ON public.user_feedback FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND organisation_id = current_organisation_id());

CREATE INDEX idx_user_feedback_user_created ON public.user_feedback(user_id, created_at DESC);
CREATE INDEX idx_user_feedback_org_created ON public.user_feedback(organisation_id, created_at DESC);