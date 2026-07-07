# 14 — Agent data map

Where the data on Hydration, Nutrition, Activity, Calories, Breathing,
Sleep and Habits comes from — and which agent owns the knowledge behind
each one.

This doc is the answer to "I don't know where that number / chip / tip
came from". It covers two completely separate lanes:

```text
USER DATA lane     progress_logs (prg_*)         → observations → results → insights
KNOWLEDGE lane     agent_knowledge_sources       → retrieved into the agent's prompt (RAG)
```

The user data lane is the user's own logs. The knowledge lane is
reference material (NHS pages, breathwork scripts, formulas) the agent
can quote. They never mix.

## Lane diagram

```text
              ┌─ progress_logs (prg_*)  ── observations ── results ── insights
 User logs ───┤
              └─ agent_daily_metrics (Wellness Score 30/30/25/15)

 Pillar agents (Ellen / Dawn / Meditation / Habit)
   ├─ READ  their own prg_* keys for the user
   └─ READ  their own agent_knowledge_sources rows (RAG) — domain-specific advice

 Aria  (main_agent / support_agent)
   ├─ READS  prg_* across all pillars (numbers only)
   ├─ DOES NOT own or read any agent_knowledge_sources
   └─ HANDS OFF specialist questions to the owning pillar agent
```

## Knowledge ownership

| Agent (`agent_key`)            | Owns knowledge for                                                       | Example sources |
| ------------------------------ | ------------------------------------------------------------------------ | --------------- |
| `wellbeing_agent` (Ellen)      | Hydration, nutrition, activity, calorie calculation                      | NHS Eatwell Guide, NHS hydration, NHS physical-activity guidelines, Mifflin–St Jeor, PAL multipliers |
| `meditation_agent`             | Breathwork (box, 4-7-8, coherent), body scan, guided, silent, movement   | Technique scripts, contraindications, duration guidance |
| `wake_agent` (Dawn)            | Sleep hygiene, chronotype, wind-down, light exposure                     | NHS sleep guidance, circadian basics |
| `habit_agent`                  | Habit formation, streak psychology, cue/routine/reward                   | Behaviour-change reference (implementation intentions, tiny habits) |
| `main_agent` / `support_agent` (Aria) | **No specialist knowledge of its own** — routes user to the owning pillar agent | — |

Current implementation status:

- Wellbeing knowledge is hard-coded in `src/features/wellbeing/knowledge.ts`
  (the `WELLBEING_KNOWLEDGE` constant). It will graduate to
  `agent_knowledge_sources` rows with `agent_key='wellbeing_agent'`.
- Meditation technique chips (Breathwork / Body scan / Guided / Silent /
  Movement) are seeded `question_options` rows for `prg_meditation_technique`
  in migration `20260527152003_*.sql`. The technique *scripts* will live
  in `agent_knowledge_sources` later — the chips stay as enum options.
- Wake and habit agents currently rely on prompt-baked guidance and will
  move to `agent_knowledge_sources` the same way.

---

## Pillar 1 — Wellbeing (Ellen)

Covers hydration, nutrition, activity and calorie calculation.

### Hydration

- **Data source (`prg_*`)**: `prg_hydration_ml` — integer millilitres per log.
- **UI surface**: `HydrationRing` + `AddHydrationAtPopover` on the
  Wellbeing Progress card.
- **Writer**: `logWellbeingEntry({ kind: 'hydration' })` in
  `src/server/features/wellbeing/log.functions.ts`. Agent path:
  `write_progress_logs` tool → same writer.
- **Reader**: `useWellbeingEntries` hook + analytics pipeline.
- **Goal**: `onb_hydration_goal_ml` in `user_preferences`; default 2000 ml
  (8 × 250 ml glasses, `WELLBEING_KNOWLEDGE.hydration_glasses_default`).
- **Knowledge source (RAG)** — owned by `wellbeing_agent`:
  - `source_key: 'nhs.hydration'`, `kind: 'static'` — NHS "Water, drinks
    and your health" page (link in `WELLBEING_KNOWLEDGE.links`).
  - Allowed framing: general guidance only, not medical advice.

### Nutrition

- **Data source (`prg_*`)**: `prg_nutrition_kcal`, `prg_nutrition_status`.
- **UI surface**: `LogMealSheet` (glass sheet) on the Wellbeing card.
- **Estimator**: `estimateMealKcal` in
  `src/server/features/wellbeing/estimate.functions.ts` — calls Lovable AI
  Gateway (`google/gemini-2.5-flash`) with the meal description, returns
  kcal + status.
- **Daily target**: computed in `src/features/wellbeing/calories.ts`
  using Mifflin–St Jeor against `user_profiles` (height_cm, weight_kg,
  date_of_birth, gender) × PAL multiplier from `onb_activity_level`.
- **Knowledge source (RAG)** — owned by `wellbeing_agent`:
  - `source_key: 'nhs.eatwell'`, `kind: 'static'` — NHS Eatwell Guide.
  - `source_key: 'formula.mifflin_st_jeor_v1'`, `kind: 'static'` —
    formula definition + PAL table (mirrors `WELLBEING_KNOWLEDGE`).

### Activity

- **Data source (`prg_*`)**: `prg_activity_kcal`, `prg_activity_minutes`.
- **UI surface**: `LogActivitySheet`.
- **Estimator**: `estimateActivityKcal` (same file as meal estimator).
- **Target**: also derived in `calories.ts` (the kcal budget pairs with
  the 150 min/week activity reference from
  `WELLBEING_KNOWLEDGE.activity_minutes_per_week`).
- **Knowledge source (RAG)** — owned by `wellbeing_agent`:
  - `source_key: 'nhs.physical_activity'`, `kind: 'static'` — NHS
    Physical activity guidelines for adults.

### Calorie calculation (formula)

- **Formula set**: `mifflin_st_jeor_v1` (see
  `WELLBEING_KNOWLEDGE.formula_set`).
- **PAL multipliers**: sedentary 1.2, light 1.375, moderate 1.55,
  very 1.725, extra 1.9 — **generic public-health values, NOT NHS PAL**
  (NHS does not publish a PAL table).
- **Reference intakes**: 2000 kcal female / 2500 kcal male — context
  only, never used as a per-user target.
- **Disclaimer**: "General guidance only — not medical advice. Targets
  are estimates; individual needs vary." This string is the disclaimer
  Ellen MUST attach to any calorie/nutrition guidance.

---

## Pillar 2 — Meditation

- **Data source (`prg_*`)**:
  - `prg_meditation_minutes` — integer duration
  - `prg_meditation_technique` — enum (breathwork / body_scan / guided /
    silent / movement)
  - `prg_meditation_mood_before`, `prg_meditation_mood_after` — 1–5
- **UI surface**: `src/features/meditation/components/` —
  `MeditationProgressCard`, sheet for logging a session.
- **Question source**: seeded by migration
  `20260527152003_e88a5e40-*.sql` (definitions + `question_options` for
  the technique chips).
- **Writer**: `write_progress_logs` tool from the meditation agent or
  the manual sheet.
- **Knowledge source (RAG)** — owned by `meditation_agent`:
  - `source_key: 'technique.breathwork.box'`, `kind: 'static'` — script
    + contraindications.
  - `source_key: 'technique.breathwork.4_7_8'`, `kind: 'static'`.
  - `source_key: 'technique.breathwork.coherent'`, `kind: 'static'`.
  - `source_key: 'technique.body_scan'`, `kind: 'static'`.
  - `source_key: 'technique.movement'`, `kind: 'static'`.
  - Future: `kind: 'rag'` once a corpus exists.
- **Reference sources** (cited authorities to seed the
  `meditation_agent` knowledge namespace; will graduate into
  `agent_knowledge_sources` rows with `kind: 'http'` when RAG goes live):

  | Technique  | Source |
  |------------|--------|
  | Breathwork | NHS — *Breathing exercises for stress* (https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/) |
  | Body scan  | NCCIH — *Relaxation Techniques: What You Need To Know* (https://www.nccih.nih.gov/health/relaxation-techniques-what-you-need-to-know) |
  | Guided     | NCCIH — *Relaxation Techniques: What You Need To Know* |
  | Silent     | NCCIH — *Relaxation Techniques: What You Need To Know* |
  | Movement   | NCCIH — *Relaxation Techniques: What You Need To Know* |

---

## Pillar 3 — Wake (Dawn)

- **Data source (`prg_*`)**: `prg_sleep_actual` + related wake keys.
- **UI surface**: TimeWheel inside `QuestionField` (the same wheel used
  across the app — clearable, glass-styled).
- **Knowledge source (RAG)** — owned by `wake_agent`:
  - `source_key: 'nhs.sleep'`, `kind: 'static'` — NHS sleep guidance.
  - `source_key: 'chronotype.basics'`, `kind: 'static'`.
  - `source_key: 'wind_down.routine'`, `kind: 'static'`.

---

## Pillar 4 — Habit

- **Data source (`prg_*`)**: per-habit `prg_*` keys created on the fly
  (see `mem://architecture/agent-vs-progress-storage`).
- **UI surface**: `src/features/habits/components/` + analytics card.
- **Knowledge source (RAG)** — owned by `habit_agent`:
  - `source_key: 'behaviour_change.implementation_intentions'`.
  - `source_key: 'behaviour_change.tiny_habits'`.
  - `source_key: 'behaviour_change.streak_psychology'`.

---

## Aria (main_agent / support_agent)

Aria is the cross-channel spine (in-app, SMS, WhatsApp, voice). It is
a **router**, not a domain expert.

### What Aria can do

- Acknowledge a topic: "Ellen tracks your hydration and calories."
- Read the user's own `progress_logs` numbers: "You've logged 1.2 L today."
- Read missing-progress context via the loader contract in
  `mem://features/progress-context-prompt`.
- Hand off: "Want me to bring Ellen in to explain the calorie target?"

### What Aria cannot do

- Quote NHS hydration / nutrition / activity guidance → that's Ellen.
- Read a breathwork script → that's the meditation agent.
- Give sleep-hygiene advice → that's Dawn.
- Give habit-formation advice → that's the habit agent.

Aria has **no `agent_knowledge_sources` rows of its own**, and is not
permitted to paraphrase another agent's sources from inside its prompt.
When a specialist question comes in, Aria must respond with a handoff
line (and, once the tool exists, a `handoff_to_agent` tool call).

### Aria quote matrix

| Topic                          | Can Aria quote? | Owner             | Handoff phrase                                                  |
| ------------------------------ | --------------- | ----------------- | --------------------------------------------------------------- |
| Hydration guidance             | No              | `wellbeing_agent` | "Let me bring Ellen in — she covers hydration."                  |
| Nutrition / Eatwell            | No              | `wellbeing_agent` | "Ellen handles nutrition — want me to open her?"                 |
| Activity guidelines            | No              | `wellbeing_agent` | "Ellen can walk you through the activity guidance."              |
| Calorie target / formula       | No              | `wellbeing_agent` | "Ellen calculates this — I can open her if you want the detail." |
| Breathwork / meditation script | No              | `meditation_agent`| "The meditation agent has the script for that."                  |
| Sleep hygiene / chronotype     | No              | `wake_agent`      | "Dawn covers sleep — should I bring her in?"                     |
| Habit formation advice         | No              | `habit_agent`     | "Your habit agent has the playbook for this."                    |
| The user's own logged numbers  | **Yes**         | (any)             | "You're at 1.2 L today, target is 2 L."                          |
| Whether a topic is tracked     | **Yes**         | (any)             | "Yes, we track that under Wellbeing."                            |

---

## `agent_knowledge_sources` — schema & access

Table columns of interest (see `supabase-tables` in the architecture
docs for the full list):

- `organisation_id` — per-org rows.
- `agent_key` — owning agent (`wellbeing_agent`, `meditation_agent`, …).
- `source_key` — stable identifier (e.g. `nhs.hydration`).
- `kind` — `static` | `rag` | `http`.
- `config` — JSON specific to the kind (URL, prompt fragment, vector
  index name, refresh cadence).
- `status` — `active` | `inactive`; only `active` rows are retrieved.
- `refreshed_at` — last successful refresh (used by future RAG sync).

### RLS

- **Read**: any authed org member can read `status='active'` rows
  (`Knowledge sources readable in org`).
- **Write**: `org_admin` only (`Admins manage knowledge sources`).
- This means Aria CAN technically SELECT every pillar's sources at
  runtime — the handoff rule is enforced in each agent's system prompt,
  not by RLS.

---

## Migration path — hard-coded → DB-backed

Today's hard-coded knowledge will move into `agent_knowledge_sources`
without breaking tooltips or UI:

1. Keep `src/features/wellbeing/knowledge.ts` as the **client fallback**
   for tooltips and disclaimers; UI imports stay unchanged.
2. Seed `agent_knowledge_sources` rows with the same content + URLs.
   The agent reads from the DB; the UI keeps reading the constant.
3. Once a row's `status='active'` and `refreshed_at` is set, remove the
   constant's copy of that specific fact and have the tooltip fetch
   from a read endpoint.
4. Repeat for meditation technique scripts (currently seeded in
   migration `20260527152003`) and for wake/habit prompt-baked guidance.

No schema change needed — the table already exists with the right
columns and RLS.

---

## Future state

- Each pillar agent runs RAG against its own `agent_knowledge_sources`
  namespace (Ellen against wellbeing rows, meditation against technique
  scripts, Dawn against sleep guidance, habit agent against
  behaviour-change reference).
- Aria remains a router with no specialist RAG. A
  `handoff_to_agent(agent_key)` tool will let Aria open the right
  pillar agent inline rather than just suggesting it in words.
- The agent-tool-access matrix (`mem://features/agent-tool-access`)
  stays as-is: per-key write scoping lives in system prompts, not in
  RLS.

## Cross-references

- `docs/06-agents.md` — agent registry, manifests, capabilities.
- `docs/07-progress-and-analytics.md` — `prg_*` keys → observations →
  results → insights.
- `mem://architecture/agent-template` — adding a new pillar agent.
- `mem://architecture/agent-vs-progress-storage` — why structured agent
  answers live in `progress_logs`, not `agent_transcripts`.
- `mem://features/aria-prompt-contract` — Aria's allowed write keys
  and ElevenLabs variable names.
- `mem://features/wellness-score` — the 30/30/25/15 formula.
- Seed migration `20260527152003_*.sql` — meditation question + options.
- `src/features/wellbeing/knowledge.ts` — current hard-coded wellbeing
  knowledge (will graduate to DB rows).