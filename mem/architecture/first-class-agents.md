---
name: First-class agents (unified contract)
description: One contract for every agent — no spine vs pillar in code. Folder shape, six surfaces, enable/disable via agents.is_active.
type: feature
---
The codebase makes **no distinction between "spine" and "pillar" agents**. Every agent — Aria, Onboarding, Support, Feedback (Anna), Analytics (Archie), Wake, Habit, Meditation, Wellbeing, and anything added next — is the same kind of object:

```text
Agent = {
  agents row (DB)              ← key, name, role, tier, is_active
  src/features/<X>/
    agent/manifest.ts          ← tools, capabilities, context loaders
    agent/useAgentTools.ts     ← ElevenLabs tool bindings (if voice)
    components/                ← surface components
    analytics/card.tsx         ← optional
    lib/                       ← agent-private helpers
    register.ts(x)             ← declares which surfaces this agent contributes
    index.ts
  supabase/functions/_shared/
    actions/<X>/tools.ts       ← that agent's tool handlers (future split)
    analytics/derives/<X>.ts   ← writes one agent_daily_metrics row per day
  agent-reconcile.ts           ← one entry (writer tools + allowed prg_<X>_* keys)
}
```

**Six surface registries — every agent declares any subset:**
- `registerHomeCard({ slot, order, Render })` → `src/modules/agents/home-card-registry.ts`
- `registerProgressCard({ order, ownsQuestion, Render })` → `src/modules/agents/progress-card-registry.ts`
- `registerAnalyticsCard(...)` → `src/modules/analytics/registerCards.ts` (legacy registry, still canonical)
- `registerGlobalMount({ order, Render })` → `src/modules/agents/global-mount-registry.ts`
- `registerSettingsPanel({ order, Render })` → `src/modules/agents/settings-panel-registry.ts`
- `registerOnboardingStep({ order, Render })` → `src/modules/agents/onboarding-step-registry.ts`

**Enable / disable is one flag.** `agents.is_active` (read by `useEnabledAgents`) gates every surface. Routes call `<GlobalMounts />`, `<SettingsPanels />`, `getHomeCards(slot).map(...)`, etc. — they never import a feature folder directly. Disabling an agent removes every one of its surfaces with zero per-surface wiring.

**Single inventory.** `src/modules/agents/registerAll.ts` is the literal list of agents in the app. Adding an agent = one line there + one `register.ts(x)` + one DB row in `agents`. Never two architectures, never a DDL.

**Storage rule (every agent, same):**
- User answers → `progress_logs`, `prg_<agent>_*` keys
- Conversation → `agent_transcripts`
- Config / telemetry / rollups → shared `agent_*` tables keyed by `agent_key`
- Daily rollup → `agent_daily_metrics` (Home + Analytics both read this)
- Derived analytics → `analytics_observations → _results → _insights` via `analytics_mappings`

**Today's transition state.** The registries exist; not every agent's surfaces have been moved off their hardcoded mount yet. Each `register.ts(x)` that's still a no-op documents the reason in its file header. The contract is fixed; migrations land file-by-file with zero churn elsewhere.

**The old "spine vs pillar" framing is dead.** It was a *mounting* difference (FAB vs card slot) dressed up as an *agent* difference. Do not reintroduce it in code, lint rules, or memory. If you find yourself writing "this is the spine version of X", you've found a missing surface registry instead.
