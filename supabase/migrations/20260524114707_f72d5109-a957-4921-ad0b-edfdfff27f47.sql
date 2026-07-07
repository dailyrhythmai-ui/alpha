-- Align agent tier assignments with the product pricing tiers
UPDATE public.agents SET tier = 'free' WHERE key = 'onboarding_agent';

UPDATE public.agents SET tier = 'plus' WHERE key IN ('main_agent', 'support_agent', 'feedback_agent', 'analytics_agent');

UPDATE public.agents SET tier = 'pro' WHERE key IN ('wellbeing_agent', 'wake_up_agent', 'habit_agent', 'meditation_agent');