---
name: Agent template
description: How to add a new pillar agent (Home + Progress + Analytics card, daily questions, analytics mapping). Copy habit, register in 4 places, done.
type: feature
---

# Adding a new agent

Mental model lives in `src/modules/agents/README.md`: every agent is either
a **pillar** (N grows over time — habit, wake, meditation, wellbeing,
future Sleep/Hydration/Fitness) or a **spine** (always 1 — onboarding,
feedback, analytics, support, main/Aria). This doc is for **pillars**.
Reference implementation: `src/features/habits/`.

## Storage decision (resolved)

All structured agent answers — public OR agent-private — live in
`progress_logs` with `prg_<agent>_*` keys. No second ledger, no
`agent_transcripts` for analytics data.

- Public daily questions (asked in the generic Q&A panel and the agent's
  own card) — just write them.
- Agent-private questions (only meaningful inside the agent's card, e.g.
  "what habit did you do today?") — same table, same key shape. Hide
  them from the generic Q&A panel via `ownsQuestion(q)` on the
  ProgressCard registration. Habit tags these with
  `metadata.context === "habit"`.

Only break this rule for fundamentally different shapes: multi-row
journaling, streaming/timeseries, cross-day plans/goals. Daily structured
answers → `progress_logs`. Always.

## Recipe

### 1. DB (one migration)

- `agents` row (`key='myagent_agent'`, `status='active'`,
  `agent_type='pillar'`).
- `question_definitions` rows for each question (`key='prg_myagent_*'`,
  `status='active'`, set `metadata.context='myagent'` for private ones).
- `question_sets` + `question_set_items` to make them daily.
- `analytics_mappings` rows — one per question — with `agent_key`,
  `source_domain`, `scoring_method`, `canonical_key`. This auto-enrols
  them in the analytics pipeline (observations → results → insights).
- Optional: `agent_question_mappings` rows for voice tool routing.
- Optional: `feature_surfaces` row if the agent is gated per-org.

### 2. Feature folder (mirror `src/features/habits/`)

```
src/features/myagent/
  index.ts
  register.tsx                    # registerHomeCard + registerProgressCard
  agent/manifest.ts               # voice manifest (if voice-enabled)
  agent/useMyagentAgentTools.ts   # tool hooks
  analytics/card.tsx              # Analytics card (registered separately)
  components/MyagentHomeCard.tsx
  components/MyagentProgressCard.tsx
```

### 3. Register in 4 places

- `src/modules/agents/registerAll.ts` — one line: `registerMyagentPillar()`.
- `src/modules/analytics/registerCards.ts` — register the analytics card.
- `supabase/functions/_shared/agent-reconcile.ts` — add entry mapping
  writer tools → allowed `prg_myagent_*` keys for post-call reconcile.
- `aria-system-prompt.md` allowed-keys list — append the new `prg_*` keys.

### 4. Optional: derive

If the agent needs a numeric daily metric in `agent_daily_metrics` (e.g.
for the Wellness Score or arrows on a sub-tile), add a derive under
`supabase/functions/_shared/analytics/derives/myagent.ts` and register
it. Otherwise skip — most agents don't need this.

## What you reuse for free

- `submitProgressEntries` writer + analytics-refresh kick.
- `agent-tool-handler` edge fn + reconcile webhook.
- Home/Progress/Analytics card registries.
- Aria prompt contract + progress-context loader.
- `ownsQuestion` filter so private questions don't leak into the generic
  Q&A panel.

## What you do NOT do

- Don't create a new table for daily structured answers.
- Don't import pillar cards from `src/routes/**` — register them.
- Don't store analytics-bound data in `agent_transcripts`.
- Don't add a second registry for "agent-private" data — the
  `ownsQuestion` predicate is the lane separator, the storage is one.

## Voice-enabled agent additions (Dawn pattern)

If the agent talks to the user via ElevenLabs (in-app / SMS / WhatsApp /
voice), follow the wake-up agent as the reference. Six steps, copy 1:1:

1. **`agent_routines` row + Talk-to-<Agent> sheet** — multi-channel delivery
   is already wired (`routine-trigger` → `outbound-agent` → `sendNotification`).
   Mirror `src/features/wake/components/TalkToDawnSheet.tsx`: delivery
   (channel + toggle) → phone (if needed) → agent-specific preferences →
   time. Each non-time step should `upsert` its preference immediately.
2. **Preference keys** — pick the `onb_<agent>_*` keys the agent owns and:
   - Add them to `AGENT_RECONCILE.<agent>.preferenceKeys` in
     `supabase/functions/_shared/agent-reconcile.ts` (post-call extractor).
   - Add `<agent>` to `write_user_preferences.allowedAgents` in
     `supabase/functions/_shared/actions.ts` so the agent can persist them
     mid-call.
3. **Question definitions** — one migration per preference key (idempotent,
   per active org), exactly like `20260526172427_*` for `onb_wake_brief_type`.
   Use `output_mapping.target='user_preferences'`, `field=<short_name>`,
   `category=<agent>`.
4. **Context loaders** — mirror BOTH:
   - `src/modules/agents/context-loaders/<agent>-context.ts` (server fn,
     inbound web voice).
   - `supabase/functions/_shared/<agent>-vars.ts` (Deno, outbound voice).
   Both must emit the same keys, both read preferences from
   `user_preferences` (NOT `progress_logs`), and both fall back to a sane
   default. Register the loader in `context-loaders/registry.ts`.
5. **Tool surface** — in `src/features/<agent>/agent/use<Agent>AgentTools.ts`
   expose the canonical 7-tool set (Dawn pattern):
   `write_progress_logs`, `write_user_preferences`, `write_agent_routines`,
   `read_progress_logs`, `read_agent_routines`, `read_analytics_insights`,
   `append_reflection`. No per-pillar `read_<agent>_insights` wrappers —
   the agent calls `read_analytics_insights` with
   `{ source_domain: "<agent>" }` and the server enforces the filter.
   Skip `read_agent_questions` if the agent's questions are fixed and can
   live in the system prompt (Dawn does this for its 3 wake questions).
6. **ElevenLabs agent** — confirm the `agents` + `agent_provider_links` rows
   exist in `/admin/agents`. Author the system prompt against
   `mem://features/aria-prompt-contract` and
   `mem://features/agent-tool-discipline`. Reference the dynamic vars the
   context loader emits.

After step 6, the agent has multi-channel delivery, mid-call settings
changes, mid-call writes to `progress_logs` (reconciled post-call), and
read access to its own analytics — the same shape as Dawn.
