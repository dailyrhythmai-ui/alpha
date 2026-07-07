DO $mig$
DECLARE _org uuid := current_organisation_id(); _set_id uuid;
BEGIN
  UPDATE question_sets SET status='active', updated_at=now()
   WHERE organisation_id=_org AND key='onboarding_core_v1' AND status='archived';

  SELECT id INTO _set_id FROM question_sets
   WHERE organisation_id=_org AND key='onboarding_core_v1' AND status='active' LIMIT 1;

  UPDATE question_set_items SET status='active', updated_at=now()
   WHERE organisation_id=_org AND question_set_id=_set_id AND status='archived';

  UPDATE question_definitions SET status='active', updated_at=now()
   WHERE organisation_id=_org AND key LIKE 'onb_%' AND status='archived';

  UPDATE question_options SET status='active', updated_at=now()
   WHERE organisation_id=_org
     AND question_id IN (SELECT id FROM question_definitions WHERE organisation_id=_org AND key LIKE 'onb_%')
     AND status='archived';
END $mig$;
