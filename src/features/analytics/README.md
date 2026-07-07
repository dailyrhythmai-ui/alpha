# analytics feature

> Edge / pipeline side (how rows get written) lives at
> `supabase/functions/_shared/analytics/ARCHITECTURE.md`. This file covers
> the UI / read side only.
>
> Contract: `/analytics` reads **only** from
> `analytics_observations` / `analytics_results` / `analytics_insights`.
> The single Node-side analytics server fn (`getAnalyticsBundleFn`)
> queries `progress_logs` only for the user's earliest `log_date`
> (Archie hero week navigator cap). All per-day projections, including
> reflection snippets (`reflection.snippet`) and mood tags
> (`wellness.mood_tags`), come through the pipeline.

## Where analytics_insights surfaces in the UI

`analytics_insights` has two visible row classes:

- `ai_focused` / `ai_daily` / `ai_weekly` → `InsightHeroCard` tabs (Focus / Daily / Weekly).
- `weekly` / `focused` (deterministic) → section-card popovers ONLY, matched via `insightForSectionTrend`.

Deterministic rows are pipeline scaffolding that feed the LLM summariser and back up section popovers when the LLM hasn't run yet. They are never rendered as a raw list to end users. Nothing else in the UI reads from `analytics_insights` directly.

## Explainability contract (modular)

Every number, trend chevron, relationship bullet, classification, and quote
that appears on `/analytics` is backed by two tables:

- `analytics_results`, the **computation** (window, sample_count, strength,
  confidence, signal_type, direction, value_*, source_observation_ids).
- `analytics_insights`, the **explanation + recommendation** language
  (body, summary, evidence_json, generated_by, model_metadata,
  source_result_ids). Deterministic rules and the LLM both write here.

**Rule**: cards never invent prose. Any sentence about a trend, relationship,
classification, frequency or distribution MUST come from `analytics_insights`
and be rendered through `<ExplainPanel>`. Cards may show numbers, sparklines
and chevrons, but the explanation reads from the insight table, with the
linked result row attached for "How this was computed" (window, N, signal,
strength, generated_by).

Wiring helpers (see `insightLinks.ts`):
- `indexInsightsByResultId(insights)` → `Map<resultId, AnalyticsInsight[]>`
- `insightForRow(row, index)` → newest matching insight or `null`
- `resultsForInsight(insight, results)` → result rows the insight cites

Any new agent card following the registry pattern inherits explainability
for free as long as it passes its result rows + insights into
`<ExplainPanel>` (directly, or via `<TrendPulsePopover insights={...}>`).

### Wellbeing card contract

The Wellness section card and Wellness Score pill obey a strict rule:
every sentence must come from either (a) deterministic counts/averages
computed over real `wellness_daily` / `read_wellbeing_window` rows, or
(b) an `analytics_insights.body` / `summary` row written for
`wellbeing_agent`. No hardcoded coaching suggestions, no per-day
narrative templates, no `canonical_key` fallbacks rendered as prose,
no fake "archie:" attribution. Sub-cards summarise only good/okay/bad
counts; the pill shows real averages and an `<ExplainPanel>` whose
content is empty when no written insight exists yet.

### Timing & work card contract (Wake / Sleep / Work / Wind Down)

The Wake, Sleep, Work, and Wind Down section cards follow the same
rule. The clickable trigger inside `<TrendPulsePopover>` is a strict
deterministic one-liner derived only from the counts computed in the
component (e.g. "3 of 5 mornings on target", "Worked 4 of 7 days",
"Wound down 2 of 3 evenings"). It is never wrapped in an `archie:`
quote, never substitutes `trend.detail_text` or an insight's
`summary`/`title`, and never invents coaching language. All
interpretation, direction, evidence quotes, confidence, "how this
was computed", comes from the matched `analytics_insights` row
rendered inside `<ExplainPanel>` when the user opens the popover.

### Reflection, Section (generic), and Habit card contract

The same rule applies to `ReflectionAnalyticsCard`,
`SectionAnalyticsCard` (the generic curate-driven card), and
`HabitAnalyticsCard`:

- The `<TrendPulsePopover>` trigger is a strict deterministic line built
  only from counts already in the component (e.g. "Reflected 4 of 7 days
  · 2-day streak", "12 signals in window · Stable", "8 check-ins ·
  3-day streak · 75% complete"). No `archie:` prefix, no italics, no
  fallback to `trend.detail_text` / insight `summary` / insight `title`,
  no hand-rolled coaching language.
- All interpretation is rendered by `<ExplainPanel>` inside the popover
  from a real matched `analytics_insights` row. When no insight matches,
  the panel synthesises a one-line factual sentence from the underlying
  `analytics_results` row (trend / classification / relationship). If
  there is no result row either, the panel renders the caller-supplied
  `emptyState` sentence — it never surfaces developer copy.
- `HabitAnalyticsCard` is wired through the analytics card registry
  (`src/features/habits/analytics/card.tsx`), which forwards
  `sectionTrend` / `sectionInsights` / `sectionRelationships` for the
  `"habit"` section key from the bundle. The component reads its 6-week
  check-in grid from `progress_logs` (canonical agent storage — see
  `supabase/functions/_shared/analytics/ARCHITECTURE.md`), and the trend
  trigger and explanation panel are backed by `analytics_results` /
  `analytics_insights` once the pipeline produces them.

## Independence contract

The analytics module runs independently of feedback, progress, and the
onboarding feature module (onboarding remains a global routing gate).

- **Required surface flag**: `analytics_page`
- **Required DB tables**: `public.analytics_observations`,
  `public.analytics_results`, `public.analytics_insights`,
  `public.analytics_mappings`, `public.analytics_agents`,
  `public.analytics_agent_versions`
- **Required agent binding (optional)**: analytics agent. The page renders
  stored insights even when the agent is unavailable.
- **Onboarding**: Onboarding remains the global gate. After onboarding is
  complete, analytics functions normally even if feedback or progress are
  disabled. Note: analytics is naturally empty until enough progress logs
  have been recorded, but that is a data-availability concern, not a code
  dependency on the progress module.
- **Cross-feature imports**: None. Analytics does not import runtime code
  from other feature modules.

## Read-hook efficiency contract

All read hooks that mount on Home or Analytics must go through React Query
(`useQuery` + shared `queryKey`) and invalidate via
`queryClient.invalidateQueries(...)` in their `aria:data-changed` handler ,
never refetch directly. This keeps `aria:data-changed` from fanning out
into N parallel requests across mounted cards, and lets multiple consumers
share one in-flight request. Heavy panels (Talk-To-* sheets,
`WellnessAnalyticsBlock`, `InsightHeroCard`) load via `React.lazy` +
`<Suspense fallback={null}>` so their bundles don't ship on first paint.
