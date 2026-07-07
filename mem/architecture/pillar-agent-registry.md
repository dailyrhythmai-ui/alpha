---
name: Pillar agent registry
description: Pillar vs spine bucket model; how Home/Progress/Analytics pillar cards register; rules for adding a new pillar agent.
type: feature
---
Two-bucket agent model:
- **Pillar** (N grows): habit, wellbeing, meditation, wake_up. Own Home + Progress + Analytics pillar cards under `src/features/<agent>/`. Wired through registries.
- **Spine** (always 1): onboarding, feedback, analytics, support, main (Aria). Hardcoded mounts (onboarding flow, settings feedback sheet, ExplainPanel, SupportHomeCard/SupportProgressCard, global Aria FAB). No registry.

The test for any new agent: "Will I ever add a second one like this?" Yes → pillar. No → spine.

**Pillar registries:**
- Home: `src/modules/agents/home-card-registry.ts` — `registerHomeCard({ id, agentKey, slot, order, enabled?, Render })`. Slots: `morning|midday|evening|global`.
- Progress: `src/modules/agents/progress-card-registry.ts` — `registerProgressCard({ id, agentKey, order, ownsQuestion, Render })`. `ownsQuestion(q)` hides matching Q&A items from the generic panel.
- Analytics: pre-existing `src/modules/analytics/agent-registry.ts`.

**Each pillar agent has `src/features/<agent>/register.tsx`** (or .ts if no JSX) exporting `register<Name>Pillar()`. Wired once in `src/modules/agents/registerAll.ts` via `ensurePillarAgentsRegistered()` called side-effect from `/home` + `/progress` routes.

**Today's reality (not aspiration):**
- Habit fully drives Home + Progress via the registry.
- Wake/Meditation/Wellbeing register as known pillars but their cards still mount inside `WakeSection`/`EveningSection`/`WellbeingSection` for layout reasons (custom grids + sheets). Each `register.ts` documents the no-op.
- Analytics cards always go through `src/modules/analytics/registerCards.ts`.

**Lint guard (`eslint.config.js`):** `src/routes/**` cannot import `@/features/habits/*`, `@/features/wake/*`, `@/features/meditation/*` directly. Wellbeing exempt for the section layout reason above. `@/features/support` exempt because it's a spine.

**Adding a new pillar agent:** 1 folder under `src/features/<agent>/` + 1 `register.tsx` + 1 line in `registerAll.ts` + 1 line in `registerCards.ts` (if it has an analytics card) + 1 DB row. Zero route edits.
