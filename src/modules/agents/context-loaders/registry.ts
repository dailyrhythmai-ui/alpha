/**
 * Context-loader registry.
 *
 * Each agent's manifest declares `contextLoaders: ["default", "routine", …]`.
 * This registry maps each key to a `(agentKey) => Promise<vars>` loader plus
 * an `empty` shape used for agents that DON'T declare the key — so a shared
 * dashboard variable list never errors with "missing required dynamic
 * variables".
 *
 * To add a new context block:
 *   1. write a new loader file in this folder (mirroring wake-context.ts),
 *   2. add an entry here with `load` + `empty`,
 *   3. add the key to `ContextLoaderKey` in manifest-types.ts,
 *   4. opt agents in by listing the key in their manifest.contextLoaders.
 *
 * `default` is always included implicitly by `composeAgentContext`.
 */
import { loadDefaultAgentContext } from "./default-agent-context";
import { loadRoutineContextFor } from "./routine-context";
import { loadProgressContextFor } from "./progress-context";
import { loadWakeContextFor } from "./wake-context";
import { loadMeditationContextFor, EMPTY_MEDITATION } from "./meditation-context";
import { loadWellbeingContextFor, EMPTY_WELLBEING } from "./wellbeing-context";
import { loadHabitContextFor, EMPTY_HABIT } from "./habit-context";
import { loadReflectionContextFor, EMPTY_REFLECTION } from "./reflection-context";
import type { ContextLoaderKey } from "../manifest-types";

type Vars = Record<string, string>;

interface LoaderEntry {
  load: (agentKey: string) => Promise<Vars>;
  empty: Vars;
}

const EMPTY_ROUTINE: Vars = {
  routine_key: "",
  context: "",
  custom_text: "",
  context_key: "",
  channel: "",
};

const EMPTY_PROGRESS: Vars = {
  missing_progress_today: "[]",
  missing_progress_count: "0",
  current_local_time: "",
  current_local_weekday: "",
  day_part: "",
  relevant_progress_now: "[]",
};

const EMPTY_WAKE: Vars = {
  planned_wake_time: "",
  local_time: "",
  local_date: "",
  brief_type: "",
  has_active_habit: "false",
  habit_label: "",
  already_logged: "false",
};

export const CONTEXT_LOADERS: Record<Exclude<ContextLoaderKey, "default">, LoaderEntry> = {
  routine: { load: loadRoutineContextFor, empty: EMPTY_ROUTINE },
  progress: { load: loadProgressContextFor, empty: EMPTY_PROGRESS },
  wake: { load: loadWakeContextFor, empty: EMPTY_WAKE },
  meditation: { load: loadMeditationContextFor, empty: EMPTY_MEDITATION },
  wellbeing: { load: loadWellbeingContextFor, empty: EMPTY_WELLBEING },
  habit: { load: loadHabitContextFor, empty: EMPTY_HABIT },
  reflection: { load: loadReflectionContextFor, empty: EMPTY_REFLECTION },
};

/**
 * Compose the dynamic-variables bag for an agent given the keys declared in
 * its manifest. `default` is always included. Loaders for keys NOT in
 * `declared` resolve to their empty shape, so the final object always has the
 * same set of variable names across every agent.
 */
export async function composeAgentContext(
  agentKey: string,
  declared: readonly ContextLoaderKey[] | undefined,
): Promise<Vars> {
  const wanted = new Set<ContextLoaderKey>(declared ?? []);
  wanted.add("default");
  const base = (await loadDefaultAgentContext()) ?? {};
  const keys = Object.keys(CONTEXT_LOADERS) as Array<keyof typeof CONTEXT_LOADERS>;
  const parts = await Promise.all(
    keys.map((k) =>
      wanted.has(k as ContextLoaderKey)
        ? CONTEXT_LOADERS[k].load(agentKey)
        : Promise.resolve(CONTEXT_LOADERS[k].empty),
    ),
  );
  return Object.assign({ agent_key: agentKey }, base, ...parts);
}
