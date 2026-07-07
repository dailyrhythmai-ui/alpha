-- Make analytics_mapping_id nullable; clean up synthetic IDs; enforce real-id integrity via trigger
ALTER TABLE public.analytics_observations
  ALTER COLUMN analytics_mapping_id DROP NOT NULL;

-- Backfill: null out any orphan mapping ids (synthetic values that don't reference real mappings)
UPDATE public.analytics_observations o
   SET analytics_mapping_id = NULL
 WHERE analytics_mapping_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.analytics_mappings m WHERE m.id = o.analytics_mapping_id);

-- Validation trigger: when set, analytics_mapping_id MUST reference a real analytics_mappings row
CREATE OR REPLACE FUNCTION public.tg_validate_observation_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.analytics_mapping_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.analytics_mappings m WHERE m.id = NEW.analytics_mapping_id) THEN
      RAISE EXCEPTION 'analytics_observations.analytics_mapping_id % does not reference a real analytics_mappings row', NEW.analytics_mapping_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_observation_mapping ON public.analytics_observations;
CREATE TRIGGER trg_validate_observation_mapping
  BEFORE INSERT OR UPDATE OF analytics_mapping_id ON public.analytics_observations
  FOR EACH ROW EXECUTE FUNCTION public.tg_validate_observation_mapping();

-- Helpful index for support lookups (now that mapping_id may be null)
CREATE INDEX IF NOT EXISTS idx_analytics_obs_domain_key
  ON public.analytics_observations (source_domain, analytics_key);
