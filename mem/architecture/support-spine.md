---
name: Support spine
description: Agent spine = agent_transcripts/agent_routines/agent_sessions/agent_routine_runs/agent_tool_calls; support is just one agent on it.
type: feature
---

The agent spine is the shared infrastructure ANY agent uses to log answers, schedule routines, hold sessions, and dispatch via in-app/SMS/WhatsApp/voice. Today only `support_agent` (`routine_key="daily_check_in"`) ships; wellbeing/aria/anna slot in next via `agentKey`/`routineKey` props on the same components.

## Canonical tables (NO `support_` prefix anywhere)

- `agent_routines` — schedule + channel per (user, agent_key, routine_key). Cols: `context` (enum `general | custom` — legacy `tracker`/`habit` rows still readable as opaque strings), `context_key`, `custom_text`, `channel`, `scheduled_time`, `timezone`, `next_run_at`.
- `agent_routine_runs` — delivery attempts. FK `routine_id → agent_routines.id`.
- `agent_sessions` — one interaction occurrence. Cols: `context`, `routine_id`, `routine_run_id`.
- `agent_transcripts` — per-answer rows. Cols: `routine_id`, `session_id`, `context`, `context_key`, `custom_text_snapshot`. (No `support_logs` table or view exists — dropped.)
- `agent_tool_calls` — Cols: `session_id`, `log_id`.
- `agent_question_mappings` — routes voice answers; `target_table` ∈ {`progress_logs`, `agent_transcripts`}.

Tool keys (in `supabase/functions/_shared/actions.ts`): `read_agent_transcripts`, `write_agent_transcripts`, `read_agent_routines`, `write_agent_routines`. Edge handlers split: `actions.agent.ts` (routines/sessions), `actions.agent.mapping.ts` (mapped voice answers).

## Folder split

- `src/features/agents/` — shared agent spine UI (future: routines/sessions/logs/cards reusable per agentKey).
- `src/features/support/` — support_agent-only (contexts list, support cards, useSupportAgentTools).
- `src/server/features/agents/` — shared spine server fns (future).
- `src/server/features/agent/` — support_agent-specific server fns.

## Rules

- `agent_routines` is the ONLY source of truth for `context`, `custom_text`, `channel`, `scheduled_time`. Never store these on `user_preferences`.
- Support is a spine, not an agent. Add new agents by registering routine metadata + reusing `SupportHomeCard`/`SupportProgressCard` with new props.
- Per-agent ElevenLabs IDs live in `agent_provider_links` keyed by `(agent_key, provider)` — no env fallbacks.
- Phone rule: `@/lib/phone` + `<PhoneInput>` only.
- Dispatcher: `dispatch-support-reminders` edge fn, single source for all channels.

## Per-context behaviour matrix (support_agent)

Full prose lives in `support-system-prompt.md`. Short form:

- `general` → walk through `{{missing_progress_today}}` via `write_progress_logs`; free check-in via `write_agent_transcripts` when done.
- `custom`  → open with `{{custom_text}}`; capture via `write_agent_transcripts`; `write_progress_logs` only if the user volunteers something matching an allowed `prg_*` key.
- `reflection` → capture via `write_progress_logs` with `prg_reflection_summary` (writer auto-appends free-text). `append_reflection` is REMOVED from the surface.
- *future tabs* → prompt-driven; no new tools.

## Channel tone

`voice` 1–2 sentences, no markdown · `sms` ≤160 chars, no markdown · `whatsapp` short plain text · `in_app` light markdown OK. Server already routed; the prompt only adapts tone/length.

## Self-scoped routine writes (enforced server-side)

`writeSupportRoutines` in `supabase/functions/_shared/actions.agent.ts` FORCES `agent_key='support_agent'` for any support_agent write, and rejects main_agent attempts to write another agent's routine (`main_agent_can_only_write_support_routines`). Channels `sms | whatsapp | voice` also require a phone on `user_profiles` (`ensureProfilePhone`). Voice + `scheduled_time` → outbound call via `routine-trigger` → `outbound-agent`.

## Adding a new context tab

1. Extend `SUPPORT_CONTEXTS` + `SUPPORT_CONTEXT_META` in `src/features/support/supportContexts.ts`.
2. Mirror the new `defaultPrompt` into `SUPPORT_CONTEXT_FALLBACK_TEXT` in `supabase/functions/_shared/actions.agent.ts`.
3. Add the option to the onboarding question `onb_support_agent_context`.
4. Add a behaviour row to `support-system-prompt.md`.
5. (Optional) Add to the ElevenLabs `{{context}}` enum if it's an explicit list.
