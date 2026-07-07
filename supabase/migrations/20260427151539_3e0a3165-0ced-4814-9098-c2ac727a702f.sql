UPDATE public.question_options qo
SET status = 'archived', updated_at = now()
FROM public.question_definitions qd
WHERE qo.question_id = qd.id
  AND qd.key = 'onb_nutrition_support'
  AND qo.value IN ('more_veg', 'less_carbs', 'less_junk')
  AND qo.status = 'active';