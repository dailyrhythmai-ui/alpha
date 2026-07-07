DO $mig$
DECLARE _org uuid := public.current_organisation_id(); _set_id uuid;
BEGIN
  UPDATE public.question_sets SET status='active', updated_at=now()
   WHERE organisation_id=_org AND key='onboarding_core_v1' AND status<>'active';

  SELECT id INTO _set_id FROM public.question_sets
   WHERE organisation_id=_org AND key='onboarding_core_v1' AND status='active' LIMIT 1;

  UPDATE public.question_set_items SET status='active', updated_at=now()
   WHERE organisation_id=_org AND question_set_id=_set_id AND status<>'active';

  UPDATE public.question_definitions SET status='active', updated_at=now()
   WHERE organisation_id=_org AND key LIKE 'onb_%' AND status<>'active';

  UPDATE public.question_options SET status='active', updated_at=now()
   WHERE organisation_id=_org
     AND question_id IN (SELECT id FROM public.question_definitions WHERE organisation_id=_org AND key LIKE 'onb_%')
     AND status<>'active';
END $mig$;