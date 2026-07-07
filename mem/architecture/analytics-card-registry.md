---
name: Analytics card registry
description: How the /analytics pillar cards are registered; how to add a new agent's analytics card without editing the page.
type: feature
---

# Analytics card registry

**Insights live on `/analytics` only.** Home cards (`<Agent>HomeCard`) stay glance-only — rings, score, mood, quick-log. Never read from `analytics_insights` or surface insight title/summary/body on `/home`. The per-agent `useXxxTopInsight` hooks have been removed; do not re-introduce them.

The pillar cards rendered on `/analytics` (Wake, Habit, Work, Wellness, Wind Down, Sleep, Reflection) are NOT hard-coded in `ArchieInsightsSection`. They are pulled from a small registry at:

- `src/modules/analytics/agent-registry.ts` — defines `AnalyticsCardEntry` + `registerAnalyticsCard` / `getAnalyticsCards`.
- `src/modules/analytics/registerCards.ts` — side-effect module that wires every card. `ArchieInsightsSection` calls `ensureAnalyticsCardsRegistered()` once at module load.

Each entry has: `id`, `agentKey | null`, `sectionKey`, `order`, optional `requiredTier`, optional `enabled(bundle)`, and a `Render` component receiving `{ bundle, rangeDays, expandedSection, toggleSection }`. Cards pull their slice from the bundle themselves via `sectionInsights/Trend/Relationships(... , sectionKey)`.

## Where adapters live

- Agent-owned: `src/features/<agent>/analytics/card.tsx` (wake, wellbeing, meditation, habits today).
- Built-ins (no dedicated agent): `src/modules/analytics/cards/` (work, sleep, reflection today).

## Adding a new agent's analytics card

1. Create `src/features/<agent>/analytics/card.tsx` exporting `export const <name>AnalyticsCard: AnalyticsCardEntry = { id, agentKey, sectionKey, order, Render }`.
2. Add ONE line in `registerCards.ts`: `registerAnalyticsCard(<name>AnalyticsCard)`.
3. Done. No edits to `ArchieInsightsSection.tsx`, no page, no DB, no pipeline change.

Cards whose `agentKey` is disabled in `useEnabledAgents` are skipped automatically. `requiredTier` gating is enforced by the existing `engine-registry` wrapper around the section.

## Insight scope selectors

`src/features/analytics/insightView.ts` is the single source of truth for which insights belong to which tab:

- `focusInsights(insights, now)` — `scope=focus` for today + current `day_part`.
- `dailyInsights(insights, now, supporting)` — today's `scope=daily` + top supporting pattern/trend rows.
- `weeklyInsights(insights, supporting)` — latest weekly window + supporting trend/relationship rows.
- `historyInsights(insights)` — archive of older weekly windows (newest first).

UI components import these from `@/features/analytics` rather than re-implementing the filter. The leftover-pool selector `sectionUsedInsightIds` still feeds the standalone `InsightsHistoryCard` for legacy parity.