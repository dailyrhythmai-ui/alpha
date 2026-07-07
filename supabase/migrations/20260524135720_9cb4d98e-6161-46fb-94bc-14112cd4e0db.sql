-- Backfill: where calorie target was unknown, the cached caloriesPct was a fake 50.
-- Null it out and recompute wellnessScore from only the metrics that have a value,
-- using the same relative weights (hydration 0.3, calories 0.3, activity 0.25, mood 0.15).
with rows as (
  select
    id,
    metrics,
    (metrics #>> '{breakdown,hydration}')::numeric as h,
    (metrics #>> '{breakdown,activity}')::numeric  as a,
    (metrics #>> '{breakdown,mood}')::numeric      as m
  from agent_daily_metrics
  where agent_key = 'wellbeing_agent'
    and formula_version = 'v1'
    and metrics #>> '{profile,calorieTargetKcal}' is null
),
calc as (
  select
    id,
    metrics,
    round(
      ( coalesce(h,0)*0.3 + coalesce(a,0)*0.25 + coalesce(m,0)*0.15 )
      /
      ( case when h is null then 0 else 0.3 end
      + case when a is null then 0 else 0.25 end
      + case when m is null then 0 else 0.15 end )
    )::int as new_score
  from rows
)
update agent_daily_metrics d
set metrics = jsonb_set(
                jsonb_set(d.metrics, '{breakdown,calories}', 'null'::jsonb, true),
                '{wellnessScore}', to_jsonb(calc.new_score), true
              ),
    updated_at = now()
from calc
where calc.id = d.id;