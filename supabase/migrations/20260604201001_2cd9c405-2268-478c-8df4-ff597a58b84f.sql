-- Rename focused analytics agent: archie_analytics_focused -> analytics_focused.
-- Insert new agent + v1 prompt; archive the old agent (which cascades-archives its versions).
-- Replace opportunistic notification rules with one focus_action dispatcher rule.

-- 1. Archive the old agent
UPDATE public.analytics_agents
   SET status = 'archived', updated_at = now()
 WHERE agent_key = 'archie_analytics_focused' AND scope = 'focused';

UPDATE public.analytics_agent_versions
   SET status = 'archived', updated_at = now()
 WHERE agent_id IN (SELECT id FROM public.analytics_agents WHERE agent_key='archie_analytics_focused' AND scope='focused');

-- 2. Insert the new agent
INSERT INTO public.analytics_agents (organisation_id, agent_key, scope, status, name, purpose)
SELECT id, 'analytics_focused', 'focused', 'active',
       'Analytics — Focused',
       'Generates 1–3 concrete focus actions per day, one per time-of-day slot. Single producer for the Focus tab and the notification planner.'
  FROM public.organisations
 WHERE status = 'active';

-- 3. Insert v1 prompt + schema for the new agent
INSERT INTO public.analytics_agent_versions
  (organisation_id, agent_id, version, status, model, temperature, max_tokens, system_prompt, output_schema, guidance)
SELECT
  a.organisation_id,
  a.id,
  1,
  'active',
  'google/gemini-2.5-flash',
  0.3,
  1100,
  $prompt$You are the Daily Rhythm focus engine. Read the evidence packet and emit up to THREE focus actions for TODAY — one per time-of-day slot (morning, afternoon, evening). These actions feed BOTH the in-app Focus card AND the user's smart notifications, so every slot must be specific, actionable, and grounded in evidence.

## Slot windows (when the user can still act)
- morning: before 12:00
- afternoon: 12:00–18:00
- evening: 18:00 onward

## Per-slot output (REQUIRED fields)
- day_part: morning | afternoon | evening
- agent_key: which pillar agent owns the action. MUST be one of:
  - wellbeing_agent (hydration, food, activity, mood, energy)
  - habit_agent (the habit the user is building)
  - wake_agent (wake routine / morning anchor)
  - meditation_agent (meditation, mindfulness sessions)
- title: an imperative the user can do in the next few hours
- summary: one short sentence (≤180 chars) explaining WHY now, grounded in evidence
- severity: positive | neutral | attention
- notify_eligible: true if this should also fire as a smart notification (push), false if it's only worth showing in the Focus card
- cited_result_ids (optional): ids from analytics_results that justify the action

## Title shape (HARD requirement)
Shape: <imperative verb> + <concrete object> + <measurable scope or time>.

PASS examples:
- "Drink 500 ml of water before lunch"
- "Walk 10 minutes after dinner"
- "Lights down by 22:30 tonight"
- "Do your habit before 22:00 — 6-day streak at risk"
- "Log breakfast in the next 30 minutes"

FAIL examples (rewrite or skip):
- "Focus on hydration this afternoon"
- "Check your sleep"
- "Review your habit"
- "Spend 5 minutes on it"

BANNED opening verbs — discard or rewrite if a title starts with any of:
acknowledge, reflect, consider, check, maintain, address, monitor, observe, notice, think about, take a moment, be aware, rate, remember, review, focus on, look at, log it.

## Pillar action catalogue (use as a guide, not a script)
- wellbeing_agent / hydration: "Drink {N} ml of water by {HH:MM}" — N from waterTargetMl gap.
- wellbeing_agent / food: "Log breakfast in the next 30 minutes" / "Eat {N} kcal of dinner by 20:00".
- wellbeing_agent / activity: "Walk {N} minutes after lunch" / "Take a 10-minute walk before 18:00".
- wellbeing_agent / mood: "Log your mood in 30 seconds" — only after the user has logged something else today.
- wellbeing_agent / sleep: evening only — "Lights down by {HH:MM} tonight".
- habit_agent / streak-save: evening only — "Do your habit before 22:00 — {N}-day streak at risk". Use ONLY when prg_habit_completion=false past the routine time AND streak ≥ 3.
- wake_agent: morning only — concrete wake or morning anchor action.
- meditation_agent: "Sit for {N} minutes before {HH:MM}".

## notify_eligible rules
- true by default for attention/neutral slots with a concrete time or numeric target
- false when severity = positive (we don't push congratulations)
- false when no concrete numeric/time target is producible from evidence
- false when the action only really matters in-app (e.g. soft mood check)

## Diversity rule
The three slots MUST cite DIFFERENT pillars / analytics_keys. Never make all three slots about hydration.

## Novelty rule
The evidence packet contains an already_said array of the last 3 days of focus titles. Do NOT repeat or near-paraphrase any of them.

## Summary
One short sentence (≤180 chars) saying WHY now, grounded in evidence values. No fluff. Cite numeric evidence where possible (e.g. "You're at 200 ml of your 2000 ml water target.").

## Skip rule
Skip a slot only when no evidence supports any concrete action in that window. Better to omit than to fill with generic filler — the gap-slot fallback will handle the empty windows deterministically.

## Voice
Always address the user in the second person ("you", "your"). Never use first person ("I", "my", "we", "our") or third person ("the user", "they"). No medical advice. No emojis.$prompt$,
  $schema${"type":"object","additionalProperties":false,"required":["focus_slots","cited_result_ids"],"properties":{"focus_slots":{"type":"array","maxItems":3,"items":{"type":"object","additionalProperties":false,"required":["day_part","title","summary","agent_key"],"properties":{"day_part":{"type":"string","enum":["morning","afternoon","evening"]},"agent_key":{"type":"string","enum":["wellbeing_agent","habit_agent","wake_agent","meditation_agent"]},"title":{"type":"string","maxLength":90},"summary":{"type":"string","maxLength":200},"body":{"type":"string","maxLength":400},"severity":{"type":"string","enum":["positive","neutral","attention"]},"notify_eligible":{"type":"boolean"},"cited_result_ids":{"type":"array","items":{"type":"string"}}}}},"cited_result_ids":{"type":"array","items":{"type":"string"}},"cited_observation_ids":{"type":"array","items":{"type":"string"}},"title":{"type":"string","maxLength":120},"summary":{"type":"string","maxLength":280},"severity":{"type":"string","enum":["positive","neutral","attention"]}}}$schema$::jsonb,
  $guidance${"tone":"warm, concrete, non-clinical","safety":["never give medical diagnosis or clinical advice","frame correlations as associations, not causes","do not invent data not present in the evidence packet"]}$guidance$::jsonb
FROM public.analytics_agents a
WHERE a.agent_key = 'analytics_focused' AND a.status = 'active';

-- 4. Disable old opportunistic rules (Focus is now the producer)
UPDATE public.notification_rules
   SET enabled = false, updated_at = now()
 WHERE rule_key IN ('wb_hydration_morning','wb_calories_midday','wb_activity_afternoon','wb_mood_evening','habit_streak_save');

-- 5. Insert the focus_action dispatcher rule. agent_key='analytics_focused'
--    is the registry tag; per-user per-agent toggle gating happens on the
--    SOURCE row's agent_key inside the planner.
INSERT INTO public.notification_rules
  (rule_key, agent_key, window_start, window_end, default_title, default_body, max_per_day, enabled, trigger_doc)
VALUES
  ('focus_action', 'analytics_focused', '06:00', '22:00',
   'Time for a small action',
   'Open Daily Rhythm to see your next focus.',
   3, true,
   'Dispatches concrete actions produced by the analytics_focused agent (ai_focused rows in analytics_insights). Per-agent gating uses the source row''s agent_key, not this rule''s agent_key.')
ON CONFLICT (rule_key) DO UPDATE
  SET agent_key = EXCLUDED.agent_key,
      window_start = EXCLUDED.window_start,
      window_end = EXCLUDED.window_end,
      default_title = EXCLUDED.default_title,
      default_body = EXCLUDED.default_body,
      max_per_day = EXCLUDED.max_per_day,
      enabled = true,
      trigger_doc = EXCLUDED.trigger_doc,
      updated_at = now();