# Analytics pipeline

`progress_logs` is the single source of truth for everything analytical we
know about a user. The `analytics-refresh` edge function turns those rows
into observations → results → insights in one pass.

```text
                progress_logs  ──────────────►  single source of truth
        (source = manual | agent | derived)
                       │
                       │  + analytics_mappings
                       │    (canonical_key, signal_type, scoring_method)
                       ▼
   ┌────────────────  analytics-refresh edge fn  ─────────────────┐
   │ 1. normalize       progress_logs   → analytics_observations  │
   │ 2. derives         per-agent compute → agent_daily_metrics   │
   │                    + derived tone rows back to progress_logs │
   │ 3. re-normalize    derived rows    → analytics_observations  │
   │ 4. recompute       trend / distribution / frequency /        │
   │                    classification / engagement /             │
   │                    relationships   → analytics_results       │
   │ 5. deterministic   results+observations → analytics_insights │
   │ 6. LLM             focused / daily / weekly                  │
   │                    → analytics_insights (generated_by=ai_*)  │
   └──────────────────────────────────────────────────────────────┘
                       │
                       ▼
              /analytics page + section card popovers
              Home wellness score (reads agent_daily_metrics)
```

## Stage tour (where each step lives)

| # | Stage                  | File |
|---|------------------------|------|
| 1 | Normalize progress     | `normalizers.ts` (`normalizeProgressLogs`) |
| 2 | Per-agent derives      | `derives/runner.ts` + `derives/registry.ts` |
| 3 | Re-normalize derived   | `analytics-refresh/index.ts` (re-uses stage 1) |
| 4 | Recompute results      | `progress.ts` (`recomputeAnalytics`) |
| 5 | Deterministic insights | `insights.ts` (`generateDeterministicInsights`) |
| 6 | LLM insights           | `llm-insights.ts` (`generateLLMInsights`) |

Supporting modules:

- `scoring.ts` — `applyScoring(mapping, answer, ctx)` converts a raw
  `progress_logs.answer` into the typed columns observation rows need
  (numeric, normalized, boolean, time, classification …).
- `math.ts` — pure helpers (`avg`, `linearSlope`, `pearson`, `dayPartFromSection`).
- `types.ts` — shared row shapes (`ObservationRow`, `MappingRow`, `WindowType`).
- `env.ts` — env reads + auth helpers used by the edge fn entrypoint.
- `kick.ts` — fire-and-forget caller for edge fns that want to trigger
  a refresh (e.g. `elevenlabs-post-call`). TanStack server fns use the
  Node mirror at `src/server/lib/kickAnalyticsRefresh.ts`.

## Tables produced (in order)

1. `analytics_observations` — one row per `(progress_log, mapping)`. Carries
   typed values + `source_domain` / `agent_key` attribution. Per-entry
   `metadata.entries[]` from `progress_logs` is preserved in
   `evidence_json.entries` so charts and the agent's
   `read_analytics_observations` tool see the exact rows the user logged.
2. `agent_daily_metrics` — per-agent per-day numeric cache (e.g. wellness
   score sub-tiles). Written by stage 2 only. Read directly by Home.
3. `analytics_results` — per-window aggregates (trend / distribution /
   frequency / classification / engagement / relationship). Cites
   `source_observation_ids` so every number is auditable.
4. `analytics_insights` — natural-language explanation rows. Cites
   `source_result_ids` + `source_observation_ids`. `generated_by` is one
   of `deterministic` / `ai_focused` / `ai_daily` / `ai_weekly`.

The UI (`/analytics`, section card popovers, `InsightHeroCard`) reads
only from these four tables. It never reads `progress_logs` directly.

## Recipes

### Add a new data domain (e.g. medication logs)

1. Add the questions to `question_definitions` + `question_set_items`.
2. Add `analytics_mappings` rows so the progress normalizer picks them up
   (one row per question_key/field that should become an observation).
3. Optional: if an agent computes numeric metrics from those rows, add a
   derive entry (see next recipe).

No edge function code changes are required.

### Add a new agent derive (numeric metrics + tone rows)

1. Copy `derives/wellbeing.ts` as `derives/<agent>.ts`. Implement
   `compute({ admin, userId, organisationId, logDate, progressLogsByKey,
   profile })` so it returns `{ metrics, formula_version, tone_logs }`
   for one (user, log_date).
2. Append the entry to `AGENT_DERIVES` in `derives/registry.ts`.

The generic `derives/runner.ts` handles candidate-day discovery, bulk
loading inputs, `agent_daily_metrics` upserts, and writing tone rows
back to `progress_logs` (which are then picked up by the normal
normalizer in the re-normalize pass).

### Add a new LLM insight scope

1. Insert an `analytics_agents` row with `scope = 'focused' | 'daily' |
   'weekly'` plus a matching `analytics_agent_versions` row holding the
   system prompt + model + output schema.

`analytics-refresh` runs every active scope per refresh; nothing else
needs to change.

## Triggering a refresh

| Caller                                | Helper |
|---------------------------------------|--------|
| TanStack server fn (Node)             | `src/server/lib/kickAnalyticsRefresh.ts` |
| Supabase edge function (Deno)         | `supabase/functions/_shared/analytics/kick.ts` |
| Cron / scheduler                      | `supabase/functions/analytics-cron/index.ts` (fans out per user) |
| Aria post-call webhook                | `elevenlabs-post-call` calls the kick helper |

All paths POST `{ user_id, organisation_id }` to
`/functions/v1/analytics-refresh` with either the `x-cron-secret` header
(preferred) or a service-role bearer token. The refresh is idempotent —
repeated calls converge on the same observations / results / insights.

## Why no Node-side pipeline?

The edge function is the **single canonical runtime**. There is no Node
mirror of normalize / recompute / insights — TanStack server fns only
kick the edge fn and read the resulting tables. After a write, the
`/analytics` bundle context refetches on `aria:data-changed` after a
~1.5s debounce so the new observations and results land in the UI
without a duplicate Node normalize pass. This keeps scoring, attribution
(`source_domain` / `agent_key`), and derives (e.g. wellbeing wellness
score) in one place and removes a whole class of "Node and Deno wrote
slightly different rows" bugs.

## Multiple observations per progress_log row

The progress normalizer is keyed by `(question_set_key, question_key,
field)` but holds a **list** of mappings per key, so one log row can
produce multiple observations. Example: a reflection note (one
`prg_reflection_summary` row) writes both a `reflection.tone` row (via
the async `llm_tone` classifier) and a `reflection.snippet` row (via
`passthrough_text` carrying the raw text into `text_value`).

## Cross-link

- UI side, including how insights surface on `/analytics`:
  `src/features/analytics/README.md`.