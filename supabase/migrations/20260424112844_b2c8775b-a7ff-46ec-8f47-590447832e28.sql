ALTER TABLE public.agents RENAME COLUMN modality TO channels;
ALTER TABLE public.agents ALTER COLUMN channels SET DEFAULT ARRAY['voice'::text];

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS persona text,
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS orb_variant text DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS tier text DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS mode text DEFAULT 'voice';

INSERT INTO public.agents (key, name, role, provider, channels, kind, tools, status, persona, tagline, description, orb_variant, tier, mode) VALUES
  ('onboarding_agent', 'Aria — Onboarding', 'onboarding', 'elevenlabs', ARRAY['voice'], 'realtime', '[]'::jsonb, 'active', 'Warm, encouraging onboarding guide', 'Your first step to a better rhythm', 'Guides new users through onboarding via voice.', 'default', 'free', 'voice'),
  ('main_agent', 'Aria — Daily Companion', 'main', 'elevenlabs', ARRAY['voice'], 'realtime', '[]'::jsonb, 'active', 'Supportive daily companion', 'Log, reflect, and build a better day', 'You do the living — I''ll find the patterns.', 'default', 'free', 'voice'),
  ('support_agent', 'Aria — Support', 'support', 'elevenlabs', ARRAY['voice'], 'realtime', '[]'::jsonb, 'active', 'Supportive tracking companion', 'Track your habits, one day at a time', 'Helps you check in on your daily supports — habits first, more kinds coming.', 'default', 'free', 'voice'),
  ('analytics_agent', 'Archie — Analytics', 'analytics', 'elevenlabs', ARRAY['voice'], 'realtime', '[]'::jsonb, 'active', 'Data-driven wellness analyst', 'Know your patterns, build a better rhythm', 'Analyses patterns in daily logs and provides insights.', 'orange', 'plus', 'voice'),
  ('feedback_agent', 'Anna — Feedback', 'feedback', 'elevenlabs', ARRAY['voice'], 'realtime', '[]'::jsonb, 'active', 'Empathetic listener', 'Talk it out, feel better', 'Share thoughts and get supportive feedback through voice.', 'default', 'free', 'voice'),
  ('habit_agent', 'Habi — Habits', 'habit', 'custom', ARRAY['voice'], 'realtime', '[]'::jsonb, 'draft', 'Patient, encouraging habit coach', 'Build better habits, one day at a time', 'Help you build or break habits with structured support.', 'gold', 'plus', 'voice'),
  ('meditation_agent', 'Medi — Meditation', 'meditation', 'custom', ARRAY['voice'], 'realtime', '[]'::jsonb, 'draft', 'Calm, centred meditation guide', 'Breathe better, think clearer, be still', 'Meditate quietly with guided breathing and voice sessions.', 'lavender', 'plus', 'voice'),
  ('responsibility_agent', 'Roxy — Accountability', 'responsibility', 'custom', ARRAY['voice'], 'realtime', '[]'::jsonb, 'draft', 'Direct, no-nonsense accountability partner', 'Tough love, no excuses. Be better', 'Tough love, no excuses. Be better.', 'magenta', 'pro', 'voice'),
  ('sleep_agent', 'Luna — Sleep', 'sleep', 'custom', ARRAY['voice'], 'realtime', '[]'::jsonb, 'draft', 'Calm, soothing sleep guide', 'Sleep better, wake up ready', 'Experimental sleep optimisation agent with ambient soundscapes.', 'indigo', 'pro', 'voice'),
  ('wake_up_agent', 'Aria — Wake-up', 'wake_up', 'elevenlabs', ARRAY['voice','sms'], 'realtime', '[]'::jsonb, 'draft', 'Energising morning companion', 'Better mornings start here', 'Proactive wake-up agent for morning routines.', 'orange', 'plus', 'voice'),
  ('wind_down_agent', 'Aria — Wind-down', 'wind_down', 'elevenlabs', ARRAY['voice','sms'], 'realtime', '[]'::jsonb, 'draft', 'Calm, soothing evening guide', 'Wind down, wake up better', 'Evening wind-down agent for relaxation routines.', 'default', 'plus', 'voice'),
  ('multimodal_coach', 'Kai — Multimodal', 'multimodal', 'openai', ARRAY['voice','chat'], 'realtime', '[]'::jsonb, 'draft', 'Holistic multimodal guide', 'See, hear, and feel your way to better', 'Multimodal wellness coach — voice, vision, and text combined.', 'grey', 'ultra', 'multimodal'),
  ('autonomous_planner', 'Nova — Autonomous Planner', 'autonomous', 'lovable_ai', ARRAY['push'], 'realtime', '[]'::jsonb, 'draft', 'Strategic autonomous planner', 'A better rhythm, planned for you', 'Autonomous agent that plans and adjusts your daily rhythm.', 'default', 'ultra', 'autonomous')
ON CONFLICT (role) DO UPDATE SET
  key = EXCLUDED.key,
  name = EXCLUDED.name,
  provider = EXCLUDED.provider,
  channels = EXCLUDED.channels,
  kind = EXCLUDED.kind,
  status = EXCLUDED.status,
  persona = EXCLUDED.persona,
  tagline = EXCLUDED.tagline,
  description = EXCLUDED.description,
  orb_variant = EXCLUDED.orb_variant,
  tier = EXCLUDED.tier,
  mode = EXCLUDED.mode,
  updated_at = now();