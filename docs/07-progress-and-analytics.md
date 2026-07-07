# 07 · Progress & Analytics

## Pipeline
```text
progress_logs ─┐                         ┌─► analytics_results
               ├─► analytics_observations ┤
(no separate support_logs)               └─► analytics_insights
                                              (deterministic + optional LLM)
```

One runtime: `supabase/functions/analytics-refresh/index.ts`. Pure logic in `supabase/functions/_shared/analytics/*.ts`.

## Triggers (every writer must kick refresh)
- Aria voice agent after `write_progress_logs`
- Manual progress save (TanStack server fn) — fire-and-forget
- Manual support save (TanStack server fn) — fire-and-forget
- Daily `analytics-cron` edge fn — fans out per `(org, user)`

Helper: `kickAnalyticsRefresh()` — call it after every progress/support write. No exceptions.

## Stages inside `analytics-refresh`
1. Normalise recent `progress_logs` → observations (`source_domain='progress'`).
2. Normalise recent support-tagged `progress_logs` → observations (`source_domain='support'`).
3. Recompute progress results: trend / distribution / frequency / classification / engagement / within-domain relationships.
4. Recompute support results: engagement per agent, trend per agent×routine.
5. Cross-domain Pearson on shared days (support ↔ progress), full attribution preserved.
6. Generate deterministic insights for both domains, carrying `source_domain` / `agent_key` / `support_type` / `relationship_scope`.
7. (Optional) LLM narrative insights when an `analytics_agent` is configured (Lovable AI Gateway, `LOVABLE_API_KEY`).

All stages best-effort; per-stage errors logged; response is still 200.

## Mappings drive scoring
`analytics_mappings` maps each canonical signal to a `scoring_method` and `value_type`. When a mapping changes, `tg_mapping_meaning_change` calls `purge_analytics_for_mapping` so historical results don't drift. Sibling helpers: `purge_analytics_for_question`, `purge_analytics_for_org`.

## Wellness Score
Single formula, shared between Home and `/analytics`:

> 30% Sleep · 30% Habits · 25% Focus · 15% Mood

Source: `agent_daily_metrics` table. Home shows the ring; pipeline only owns sub-tile arrows and the good/okay/bad day strip.

## Analytics card registry
Pillar cards on `/analytics` are registry-driven. Add a new agent card = one file + one register line. Includes insight scope selectors: **focus / daily / weekly / history**.

## Aria progress context (loader contract)
On every Aria session, the loader provides:
- `missing_progress_today` — JSON string array, up to 15 unanswered items today
- `missing_progress_count` — total unanswered today
- `relevant_progress_now` — JSON subset matching `day_part`
- `current_local_time`, `current_local_weekday`, `day_part`

Future fallback tool: `read_today_progress_context` — same shape, on demand.

## Aria prompt contract (writer shape)
`write_progress_logs` payload is a JSON-encoded string:
```json
{"source":"voice","entries":[{"question_key":"prg_mood_status","value":"good"}]}
```
- `"value"` not `"answer"`
- One entry per question
- `log_date` only if the user refers to another day
- `tz` only when explicit
- Canonical allowed-key list lives in [06-agents.md](./06-agents.md)

## Free-text vs numeric write rules
- Free-text keys (`prg_*_text`, `prg_reflection_summary`) — **auto-append** in the writer; multiple calls in a day stack.
- Numeric / categorical keys — **overwrite** the day's row.

## Daily Rhythm card — per-section status
`useRhythmOverview` (`src/features/analytics/hooks/useRhythmOverview.ts`) drives the per-section tiles on the Daily Rhythm card.

- `isMeaningfulAnswer()` decides what counts as a real entry. Empty strings, `null`, empty arrays, and sentinel objects (`{ value: null }`, `{ value: "" }`) are ignored. Any other value — including a single free-text reflection — counts.
- For each section on a given `log_date`, let `c` = count of meaningful answers and `t` = target count for that section:
  - `c >= t` → **done** (green)
  - `c >= 1` → **partial** (amber)
  - else → **none**
- Completion % over the selected window weighs `done = 1`, `partial = 0.5`, `none = 0`.

So a section with a single canonical question (e.g. Reflection → `prg_reflection_summary`) flips straight to **done** the moment the user logs anything — never **partial**.

## LLM insight sanitization
LLM-generated insight text must never leak IDs into user-facing fields. Defense in depth:

1. **System prompt (STRICT rule)** — `title`, `summary`, `body` are natural prose only. No UUIDs, no `(id: ...)`, no `[id: ...]`. Reference evidence by description ("your sleep quality was rated Bad").
2. **`sanitizeInsightText()`** post-processor strips parenthetical IDs and bare UUIDs before insert.

IDs only live in `cited_result_ids` / `cited_observation_ids`. Applied in both `supabase/functions/_shared/analytics/llm-insights.ts` (edge) and `src/server/features/analytics/llm-insights.server.ts` (server fn).
