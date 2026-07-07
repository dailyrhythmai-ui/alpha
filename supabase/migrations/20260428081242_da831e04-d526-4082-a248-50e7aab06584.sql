-- 1. support_routines: rename support_prompt_key → support_context_key
ALTER TABLE public.support_routines RENAME COLUMN support_prompt_key TO support_context_key;

-- Collapse support_focus into support_context/support_custom_text
-- Rows with focus + general context become custom
UPDATE public.support_routines
   SET support_context = 'custom',
       support_custom_text = COALESCE(support_custom_text, support_focus)
 WHERE support_focus IS NOT NULL
   AND support_focus <> ''
   AND support_context = 'general';

-- For other rows with focus set, preserve text if custom_text empty
UPDATE public.support_routines
   SET support_custom_text = COALESCE(support_custom_text, support_focus)
 WHERE support_focus IS NOT NULL
   AND support_focus <> ''
   AND support_custom_text IS NULL;

ALTER TABLE public.support_routines DROP COLUMN support_focus;

-- 2. support_logs: rename
ALTER TABLE public.support_logs RENAME COLUMN support_prompt_key TO support_context_key;
ALTER TABLE public.support_logs RENAME COLUMN support_prompt_snapshot TO support_custom_text_snapshot;

-- 3. Analytics tables — drop legacy columns outright
ALTER TABLE public.analytics_mappings     DROP COLUMN IF EXISTS support_type;
ALTER TABLE public.analytics_mappings     DROP COLUMN IF EXISTS support_prompt_key;
ALTER TABLE public.analytics_observations DROP COLUMN IF EXISTS support_type;
ALTER TABLE public.analytics_observations DROP COLUMN IF EXISTS support_prompt_key;
ALTER TABLE public.analytics_results      DROP COLUMN IF EXISTS support_type;
ALTER TABLE public.analytics_results      DROP COLUMN IF EXISTS support_prompt_key;
ALTER TABLE public.analytics_insights     DROP COLUMN IF EXISTS support_type;
ALTER TABLE public.analytics_insights     DROP COLUMN IF EXISTS support_prompt_key;