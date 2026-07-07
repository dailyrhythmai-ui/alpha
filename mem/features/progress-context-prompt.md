---
name: Aria progress context
description: Loader contract for Aria's progress session vars (missing_progress_today/_count), the ElevenLabs prompt snippets for Progress and Support Routine (tool-based), write rules, and the spec for the future read_today_progress_context fallback tool.
type: feature
---

# Aria Progress Context — loader contract + prompts

Aria (`main_agent`) receives a small canonical set of dynamic variables at session start. Every other agent gets empty defaults from `registry.ts` so shared dashboard tools never error.

Final canonical Aria variable list:

```
user_id, organisation_id, first_name,
missing_progress_today, missing_progress_count
```

Support routine is intentionally NOT loaded as session vars — Aria reads it on demand via `read_agent_routines` (see §2). Freshness > pre-loading for that data.

---

## 1. Progress context (`src/modules/agents/context-loaders/progress-context.ts`)

- `missing_progress_today` — JSON **string**, max **15** items, ordered by `question_set_items.order_index`. Each item:
  ```json
  { "key": "...", "prompt": "...", "response_type": "...", "options": [{ "value": "...", "label": "..." }] }
  ```
  `options` is included **only** for `single_select` / `multi_select`.
- `missing_progress_count` — stringified **true** total of unanswered questions (uncapped, may exceed 15).
- "Today" is resolved via `todayIsoInZone(user_profiles.timezone)` → tz hint → UTC, same helper as the Progress page.
- Active question set = highest `version` with `status='active'` on `surface_key='progress_page'`.
- Empty defaults for non-main agents: `missing_progress_today: "[]"`, `missing_progress_count: "0"`.

### Write contract

- Normal answers: `write_progress_logs` with `entries: [{ question_key, value }]`.
- `prg_reflection_summary`: send as a **normal `entries[]` item** on `write_progress_logs`. There is NO top-level `reflection` field on `progressWriteSchema`. The backend detects free-text `response_type` and **appends** a tagged `[aria HH:MM]` chunk via `mergeFreeText` — never overwrites. Legacy `append_reflection` tool still exists for back-compat but is not needed.
  Example: `{"source":"voice","entries":[{"question_key":"prg_reflection_summary","value":"Felt focused after the morning walk."}]}`
- No mid-session refresh of `missing_progress_today`. Aria tracks her own successful writes in-session.

### Aria prompt snippet — Progress (paste into ElevenLabs)

```
### Progress Context

At the start of the session, you may receive:

- {{missing_progress_today}}: a JSON string containing up to 15 unanswered Progress questions for today.
- {{missing_progress_count}}: the total number of unanswered Progress questions for today.

Use {{missing_progress_today}} as your starting source of truth for what to ask next.

Each item may contain:
- key
- prompt
- response_type
- options, only for single_select or multi_select questions

Ask only from the unanswered questions in {{missing_progress_today}} unless the user clearly asks for something else.
Ask questions in the order provided.

If {{missing_progress_count}} is "0", do not ask Progress questions. Briefly acknowledge that today's Progress is complete and offer to review or update anything.

If {{missing_progress_count}} is greater than the number of visible items in {{missing_progress_today}}, continue only with the questions you can see. Do not invent missing questions.

After a successful write_progress_logs call, remember that answer during this conversation and treat that question as answered. Do not ask it again unless the user wants to change it.

The progress context is loaded only at session start. It is not automatically refreshed during the conversation.
```

---

## 2. Support routine — tool-based (no session vars)

Aria uses `read_agent_routines` / `write_agent_routines` on demand. No `support_*` dynamic variables. Always fresh, fewer vars to maintain.

### Aria prompt snippet — Support Routine (paste into ElevenLabs)

```
### Support Routine

If the user asks about their support call, support text, WhatsApp message,
reminder, or check-in, call read_agent_routines and look for an item where
agent_key is "support_agent" and status is "active".

If found, describe it naturally:
- channel "voice"    → "support call"
- channel "sms"      → "support text"
- channel "whatsapp" → "WhatsApp support message"
- channel "in_app"   → "in-app support reminder"

Mention scheduled_time if present. Summarise custom_text naturally only if
the user asks what the routine says or focuses on.

If no active support_agent routine is returned, say plainly that you don't
see one set up.

To change the time, channel, or custom text: briefly confirm, then call
write_agent_routines. After a successful write, remember the updated routine
during this conversation.
```

---

## 3. Future fallback: `read_today_progress_context`

Do **not** add yet. Build later when any of these become real needs:
- User asks "what have I already logged today?"
- User edits Progress in the UI while still talking to Aria (mid-session drift).
- Long voice sessions or multi-device usage.
- Recovery after an uncertain or failed `write_progress_logs`.
- Aria needs to review **answered** values, not just missing ones.

Prefer this targeted shape over a generic `read_progress_logs`:

```json
{
  "date": "YYYY-MM-DD",
  "answered": [{ "question_key": "...", "value": "..." }],
  "missing":  [{ "key": "...", "prompt": "...", "response_type": "...", "options": [] }],
  "missing_count": 0
}
```

Implementation rules when we build it:
- Reuse the **same** loader internals as `progress-context.ts` (same `todayIsoInZone`, same active question set selection, same `question_set_key`, same `question_options` join). Do not fork the logic.
- Register in `supabase/functions/_shared/actions.ts` (single source of tools) and surface via `app-data` (JWT) for client-side and `agent-tool-handler` (x-agent-secret) for ElevenLabs.
- Add to `main-agent-tools.ts` only after the EL dashboard flips it on.