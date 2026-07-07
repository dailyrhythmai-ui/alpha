---
name: analytics pipeline
description: Canonical analytics pipeline. progress_logs is the only source; agent_transcripts is transcript-only.
type: feature
---
# Analytics pipeline (2026-05-23)

**Single source of truth: `progress_logs`.**
Every per-day fact about the user — typed input, voice-captured input, agent-derived tone — lives in `progress_logs` with `source ∈ {manual, agent, derived}` (enforced by a DB CHECK constraint) and is keyed by `(question_set_key, question_key, field)`. `analytics_mappings` is the rule layer that turns those rows into `analytics_observations`.

Channel and agent detail live in `metadata`, not `source`:
- voice writes → `source='agent'`, `metadata.channel='voice'`, `metadata.agent_key=<key>`
- in-app agent writes → `source='agent'`, `metadata.channel='in_app'`, `metadata.agent_key=<key>`
- pipeline-derived tone rows → `source='derived'`
- manual UI edits → `source='manual'`

Never write `source='voice'` or a raw agent key into `source` — the CHECK constraint will reject it. The public `write_progress_logs` schema still accepts `"manual" | "voice"` as input; the handler normalises before insert.

**`agent_transcripts` is transcript memory only.** Never read by the analytics pipeline. Aria/support agents still write conversational turns there for context retrieval, but no observation/result/insight is derived from it.

**Do NOT split per-agent fact tables.** Each new agent (wake, wellbeing, habit, meditation, travel, future…) writes its facts into `progress_logs` via `actions.agent.mapping.ts`, tagged with its `agent_key` through `analytics_mappings`. Per-agent separation is by `agent_key`, not by table. The only exceptions are fundamentally different shapes that already have their own tables (`agent_sessions`, `agent_tool_calls`, `agent_routine_runs`).

**Querying "agent-produced facts" as a separate surface:** use the `agent_facts` view (`select * from progress_logs where source in ('agent','derived')`). It's a read-only convenience — the data lives in `progress_logs`.

## Tables
| Table | Role | Written by | Read by |
|---|---|---|---|
| `progress_logs` | Per-day fact ledger | UI forms, agent writer tools, derive runner | `normalizeProgressLogs` |
| `analytics_observations` | Normalised facts | `normalizeProgressLogs` only | `recomputeAnalytics`, insights |
| `analytics_results` | Trend/distribution/frequency/engagement/relationship rollups | `recomputeAnalytics` | UI cards, insights |
| `analytics_insights` | Deterministic + LLM insight rows | `generateDeterministicInsights`, `generateLLMInsights` | UI |
| `agent_daily_metrics` | Per-agent numeric cache (e.g. wellness sub-tiles) | derive runner | UI home/analytics cards |
| `agent_transcripts` | Conversational transcript | agent writer tools | agent context loaders only |
| `analytics_text_classifications` | Reserved cache for future server-side LLM text classification | — | — |

## Edge fn pipeline (`analytics-refresh`)
1. `normalizeProgressLogs` → `analytics_observations`
2. `runAgentDerives` → writes derived tone rows back to `progress_logs` (source='derived') + `agent_daily_metrics`
3. Re-normalize progress to pick up derived rows
4. `recomputeAnalytics` → trend / distribution / frequency / classification / engagement (overall + per-agent via `agent.{agent_key}.engagement`) / relationships (within- and cross-agent Pearson, since groups are split by source_domain + agent_key)
5. `generateDeterministicInsights`
6. (optional) `generateLLMInsights`

## Focus agent (`analytics_focused`) — single producer for Focus tab + notifications
- Agent key: `analytics_focused` (renamed from `archie_analytics_focused`).
- Writes `ai_focused` rows into `analytics_insights`, one per day_part
  (morning / afternoon / evening).
- Each row stamps `agent_key` (`wellbeing_agent` / `habit_agent` /
  `wake_agent` / `meditation_agent`) and `metadata.notify_eligible`.
- The same rows feed BOTH the in-app Focus card (`InsightHeroCard`) AND
  the notification planner's `focus_action` rule — no second LLM, no
  duplicated reasoning. After dispatch, the planner stamps
  `metadata.notified_at` + `metadata.notified_channel` on the source row
  (renders the "Sent ✓" chip).
- Adding a new pillar agent's nudges = extend the prompt catalogue
  (one entry) + register the toggle in `notification-agents.ts`.
  Do NOT add a new producer.

## Adding a new agent
1. Add `prg_*` questions to `question_definitions` + `question_set_items`.
2. Add `analytics_mappings` rows (source_domain=agent's pillar, agent_key=agent's key).
3. Agent writer tool routes through `actions.agent.mapping.ts` → `progress_logs`.
4. (Optional) Add a derive entry in `supabase/functions/_shared/analytics/derives/registry.ts` if the agent computes a numeric metric.
