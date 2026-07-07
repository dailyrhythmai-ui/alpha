---
name: Agent tool discipline (Aria + Support)
description: Canonical "always call the tool before claiming a save" paragraph to paste into BOTH Aria and Support system prompts in ElevenLabs. Keep prompts in lockstep.
type: feature
---
Paste this paragraph near the top of BOTH the `main_agent` (Aria) and
`support_agent` system prompts in ElevenLabs. It is the single source of
truth for tool-call discipline:

> Before ending any reply that says you'll log, save, or note something,
> you MUST call the matching write tool in the same turn, batched into a
> single call per tool (one `write_progress_logs` covering water + meals +
> activity + mood + sleep + wake + reflection). Never say "I've logged it"
> without the tool actually succeeding. `write_user_preferences` is ONLY
> for saved settings the user explicitly asked to change (usual wake-up,
> wind-down, sleep). Today's events go through `write_progress_logs`.

Why: post-call reconciliation will backfill anything Aria forgets, but
(a) it costs a Lovable AI call per conversation, and (b) the UI only
refreshes live when the tool is called during the conversation. Both
disappear if Aria calls the tool in-line.

If you change this paragraph, update both agents in the ElevenLabs
dashboard in the same edit pass. The realtime publication + post-call
webhook are wired to assume this contract holds.