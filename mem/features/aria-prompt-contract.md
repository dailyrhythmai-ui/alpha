---
name: aria-prompt-contract
description: Aria ElevenLabs prompt contract — single tool, dual shapes (numeric or free-text), server-side AI enrichment
type: feature
---
Aria (main_agent) has ONE write tool: `write_progress_logs`. Every entry
lands in `progress_logs` (single write path — never re-route to wellbeing
writers). Modularity is at the AGENT level, not the writer.

Per wellbeing domain Aria can send EITHER shape:

Numeric (preferred when user gives numbers):
- `{ question_key: "prg_water_glasses", value: 4 }`
- `{ question_key: "prg_meals_count",   value: 1, metadata: { label: "chicken curry" } }`
- `{ question_key: "prg_movement_minutes", value: 30, metadata: { label: "walk" } }`

Free-form text (server AI estimates the numbers):
- `{ question_key: "prg_water_text",    value: "had a water bottle" }`
- `{ question_key: "prg_meal_text",     value: "chicken curry, rice, side salad" }`
- `{ question_key: "prg_activity_text", value: "30 min walk this morning" }`

Server enrichment lives in `supabase/functions/_shared/ai-estimate.ts`
and runs inside `write_progress_logs` BEFORE insert. Result is stored
in the row's `metadata.ai_estimate` as
`{ kcal?, glasses?, minutes?, items?, type?, confidence, model }`.

The wellbeing reader (`read_wellbeing_today`) unions BOTH sources by key:
- Ellen's `wellbeing_daily` rows (water_glass_logged / food_kcal_logged /
  activity_kcal_logged / mood_today)
- Aria's `progress_daily_v1` rows (prg_water_glasses + prg_water_text →
  glasses; prg_meal_text.ai_estimate.kcal → food_kcal; prg_activity_text
  .ai_estimate.kcal → activity_kcal). `prg_meals_count` and
  `prg_movement_minutes` intentionally NOT folded into kcal rings
  (no fake conversion).

Dynamic variables in the ElevenLabs prompt: `{{first_name}}`,
`{{missing_progress_today}}`, `{{missing_progress_today_count}}`,
`{{user_id}}`.

Allowed keys: any active key in `progress_daily_v1` (see
question_definitions). The three new free-text keys are hidden
from the Progress page UI (`metadata.hidden = true`).

## Structured key mapping (do NOT route to reflection)

These map to dedicated UI fields and MUST be sent as their own entries,
not folded into `prg_reflection_summary`:

- wake feeling → `prg_wake_up_status` ∈ {great, refreshed, okay, groggy, rough, rough_start}
- sleep quality → `prg_sleep_status` ∈ {good, okay, bad} (note: "well" → `good`)
- mood state → `prg_mood_status` ∈ {good, okay, bad}
- mood adjectives → `prg_mood_tags` ⊆ {great, happy, calm, focused, energised, alright, okay, tired, low, anxious}

`prg_reflection_summary` is the journal/free-text field only — use it for
open reflection, not for wake/sleep/mood single-words.

Server safety net: `write_progress_logs` normalises common synonyms
(e.g. `well`→`good`, `rough start`→`rough_start`) and, when reflection
text contains a clear wake/sleep/mood phrase, automatically emits the
matching structured entry. The prompt is still the contract — the
normaliser exists to stop bad rows from reaching the UI.

## Support agent (shares Aria's progress writer)

The `support_agent` is ONE ElevenLabs agent that branches behaviour on the
`{{context}}` dynamic variable (`general` | `custom` | `reflection`).
It shares Aria's `write_progress_logs` tool — same dual-shape contract,
same allowed keys — but is gated softly by the system prompt:

- `general` → behave like Aria. Greet, walk the user through
  `{{missing_progress_today}}` via `write_progress_logs`. Once everything
  is filled, ask a short open-ended check-in and capture via
  `write_agent_transcripts`.
- `custom`  → open with `{{custom_text}}`. Capture answer via
  `write_agent_transcripts`. Do NOT call `write_progress_logs` unless the user
  volunteers numbers.
- `reflection` → open with the reflection prompt. Capture answer via
  `write_progress_logs` with `{ question_key: "prg_reflection_summary",
  value: <user text> }`. The writer auto-appends free-text keys with an
  `[aria HH:MM]` tag, so morning + evening reflections stack on the same
  row. `append_reflection` is REMOVED from the support surface.

Server-side: `support_agent` is in `write_progress_logs.allowedAgents` and
in `READ_AGENTS`. Routine/preference scoping is unchanged (`agent_key =
'support_agent'`). No per-context server enforcement — the prompt is the
contract.

Future tabs (e.g. `mood`, `wellbeing`): extend `SUPPORT_CONTEXTS` in
`src/features/support/supportContexts.ts` + mirror into
`SUPPORT_CONTEXT_FALLBACK_TEXT` in `actions.agent.ts`. Behaviour is
prompt-driven — no new tools, no new edge functions. Full per-context +
per-channel contract lives in `support-system-prompt.md`.
