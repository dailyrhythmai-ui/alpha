# support feature

Self-contained module for the **support_agent** and the support feature surface.

## What lives here

- `components/SupportHomeCard.tsx`, used on Home, `/support`, and the Profile/Settings screen.
- `components/SupportProgressCard.tsx`, used on the Progress page.
- `agent/useSupportAgentTools.ts`, client tool surface bound to `support_agent`
  in `src/modules/agents/bindings.ts`.
- `index.ts`, the only public entry point.

Support is the **cross-channel Aria spine** (in-app / SMS / WhatsApp / voice) that
writes user answers into the Progress sections owned by the rhythm agents. It
intentionally does **not** own a dedicated Analytics card, Archie reads what
Aria writes via the existing per-section analytics cards. Per-agent surfaces
(Habit / Wake / Wellbeing / Meditation) own their own Home + Progress +
Analytics cards under `src/features/<agent>/`.

## Server-side

All server logic lives under `src/server/features/agent/`:

- `support.functions.ts`, server functions consumed by the cards.
- `dispatch.server.ts`, multi-channel reminder dispatcher.
- `engine.server.ts`, analytics normalisation + cross-domain results.
- `helpers.server.ts`, the **only** API other features may use to write to
  `agent_routines` / `agent_sessions` / `agent_transcripts` /
  `agent_routine_runs` (e.g. onboarding seeding routines, account deletion).
- `types.ts`, the agent spine contract.

## Boundary rules

1. The support feature must not import from sibling feature folders
   (`onboarding`, `progress`, `analytics`, `feedback`, `agents/aria`) or from
   sibling agent tool-sets (`main-agent-tools`, `analytics-agent-tools`,
   `feedback-agent-tools`).
2. Other features must consume support through this folder's `index.ts` (UI +
   agent hook) or through `helpers.server.ts` (writes). Direct
   `from("agent_routines")`-style writes outside `src/server/features/agent`
   are not allowed.
3. The agent spine is shared by `support_agent` and any future support-spine
   agent (coach, medication, education, …). Add a new `agent_key` value, never
   a new table.

## Adding a new spine agent (e.g. `meditation_agent`)

The agent spine is designed so a new first-class agent can ship without
schema changes or new components. Recipe:

1. **Insert the agent** in `public.agents` (key, name, role,
   `agent_type='support_spine'`, `is_active=true`, `status='active'`).
2. **Register in code**:
   - Add the key to `AGENT_IDS` in `src/modules/agents/registry.ts`.
   - Add the key to `ROUTINE_OWNING_AGENTS` in `src/modules/agents/bindings.ts`.
   - Add a binding entry in `bindings.ts` pointing to `useSupportAgentTools`
     (or a new hook if the agent needs different client tools).
3. **Question content** (data only):
   - Insert `question_sets` rows owned by the agent
     (`owner_agent_key='meditation_agent'`). Use `metadata.opening_prompt`
     and optional `metadata.time_window` for time-aware sets.
   - Insert `question_definitions` for each `med_*` source key.
   - Link via `question_set_items`.
4. **Writer**, the agent calls `write_progress_logs` with its `prg_*`
   keys directly. There is no separate mapping table; if a new dimension
   is needed, add a `prg_*` row to `question_definitions` + a
   `progress_log_v1` set item, then list the key in the agent's
   reconcile entry in `agent-reconcile.ts`.
5. **Analytics**, automatic via `analytics_mappings`. Insert one row per
   new canonical signal with `agent_key='meditation_agent'`, the right
   `source_domain` (`'progress'` or `'support'`), `signal_type`,
   `value_type`, and `scoring_method`. The pipeline picks it up; no code
   changes.
6. **UI**, `SupportHomeCard` and `SupportProgressCard` already accept
   `agentKey`/`routineKey` props. Once a 2nd agent ships, `/support` becomes
   a `.map()` over the user's enabled routines. First-class agents (e.g.
   `habit_agent`) ship their own dedicated Home/Progress/Analytics cards
   under `src/features/<agent>/` instead of reusing the Support cards.
7. **Voice (optional)**, register the agent in the ElevenLabs dashboard,
   point its webhooks at `agent-tool-handler`, set the `agent_key` enum to
   the new key. Reuses `read_agent_questions` / `write_progress_logs` /
   `end_agent_session` unchanged.

## Disable / delete the support agent

Admin server functions in `src/server/agents/agents.functions.ts`:

- `disableAgentFn({ agent_key })`, sets `agents.is_active=false` +
  `status='inactive'` and pauses every `agent_routines` row for that
  agent in the org. The three support cards hide automatically because
  they consult `useEnabledAgents`.
- `enableAgentFn({ agent_key })`, flips `is_active` and `status` back to
  active. User routines remain paused; the user re-enables them from the
  card.
- `deleteAgentFn({ agent_key })`, destructive. Calls the
  `purge_agent_for_org` SQL function (deletes mappings, owned question
  sets + items, agent_transcripts / sessions / runs / routines, agent_tool_calls
  for that agent) and then sets `agents.status='archived'`. Spine and
  other agents remain intact.

All three are guarded by `org_admin`.
