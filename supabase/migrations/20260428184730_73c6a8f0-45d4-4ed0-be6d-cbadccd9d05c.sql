UPDATE public.question_definitions
   SET output_mapping = jsonb_set(output_mapping, '{field}', '"first_name"'::jsonb),
       updated_at = now()
 WHERE key = 'onb_first_name'
   AND status = 'active';