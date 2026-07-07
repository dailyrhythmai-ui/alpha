# Agents module

Daily Rhythm has 9 agents but they split into two clearly different
shapes. The mental model, and the only test that matters when adding a
new one, is:

> **"Will I ever add a second agent like this one?"**

## The two buckets

### Pillar agents, `N grows over time`

`habit_agent`, `wellbeing_agent`, `meditation_agent`, `wake_up_agent`, and
any future Sleep / Hydration / Fitness agent.

- Each one owns a daily life domain.
- Each one owns up to three pillar cards: **Home**, **Progress**,
  **Analytics**.
- All three slots are driven by registries so adding the next pillar
  agent is one folder + one register call.

| Slot | Registry | Renders on |
|---|---|---|
| Home | `src/modules/agents/home-card-registry.ts` | `/home` |
| Progress | `src/modules/agents/progress-card-registry.ts` | `/progress` |
| Analytics | `src/modules/analytics/agent-registry.ts` (pre-existing) | `/analytics` |

The route loops the registry. Pillar code never appears in route files.

### Spine agents, `always exactly 1`

`onboarding_agent`, `feedback_agent`, `analytics_agent`, `support_agent`,
`main_agent` (Aria).

- Each has a unique, hardcoded mount: onboarding flow, Settings feedback
  sheet, `<ExplainPanel>` inside other agents' analytics cards,
  `SupportHomeCard` / `SupportProgressCard`, the global Aria FAB.
- There is no registry. A registry for 1 thing is overhead.
- Adding the second one of any of these isn't a thing, you'd be
  redefining the spine, not adding an agent.

## How to add a new agent

1. **Pick a bucket.** "Will I ever add a second agent like this one?"
   Yes → **pillar**. No → **spine**.
2. **Pillar path**:
   - Create `src/features/<agent>/` with its cards, manifest, and tools.
   - Create `src/features/<agent>/register.tsx` (use `.tsx` if the file
     contains JSX, otherwise `.ts`) exporting `register<Name>Pillar()`
     that calls `registerHomeCard` / `registerProgressCard` for each card
     the agent owns.
   - Add one line to `src/modules/agents/registerAll.ts`.
   - Analytics card: add to `src/modules/analytics/registerCards.ts`
     (separate registry, same pattern).
3. **Spine path**:
   - Add one dedicated mount point in the route or page that owns the
     surface. No registry, no `register.ts`.
4. **Both paths**: add the agent row to the DB with `status='active'`.

## Lint rule

`src/routes/**` is blocked from importing pillar agent cards directly
(`@/features/habits/*`, `@/features/wake/*`, `@/features/meditation/*`).
`@/features/wellbeing/*` is currently exempt because some Wellbeing
cards still mount inside `WellbeingSection` for layout reasons, that's
intentional and documented in `src/features/wellbeing/register.ts`.

If you find yourself wanting to import a pillar card from a route, you
almost certainly want to register it instead.

## What stays out of the registry on purpose

- `WellbeingSection`, `WakeSection`, `EveningSection` still mount their
  own pillar cards inline. Those sections have custom grids and side
  sheets (e.g. `BodyMetricsSheet`) that aren't worth rebuilding just to
  satisfy the registry. Each affected `register.ts` documents this.
- The analytics card registry is left alone, it already worked and
  copying its shape would duplicate code without value.
- Spine agents stay hardcoded. See above.