ALTER TABLE public.support_routines RENAME COLUMN support_type TO support_context;
ALTER TABLE public.support_routines RENAME COLUMN support_prompt TO support_custom_text;
ALTER TABLE public.support_sessions RENAME COLUMN support_type TO support_context;