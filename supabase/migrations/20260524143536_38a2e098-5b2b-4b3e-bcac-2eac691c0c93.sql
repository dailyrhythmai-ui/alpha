-- Backfill classification_key/label/rank on wellness analytics observations
-- whose category_value is one of good/okay/bad. Past scoring runs left these
-- columns NULL because passthrough_category and category_to_score didn't emit
-- the classification triplet for tone strings.
UPDATE public.analytics_observations
SET classification_key = lower(category_value),
    classification_label = initcap(lower(category_value)),
    classification_rank = CASE lower(category_value)
      WHEN 'good' THEN 3
      WHEN 'okay' THEN 2
      WHEN 'ok'   THEN 2
      WHEN 'bad'  THEN 1
    END
WHERE canonical_key LIKE 'wellness.%'
  AND classification_label IS NULL
  AND lower(coalesce(category_value, '')) IN ('good','okay','ok','bad');