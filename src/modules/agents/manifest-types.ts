/**
 * Agent manifest contract.
 *
 * Each domain agent ships a `manifest.ts` inside its feature folder
 * (`src/features/<feature>/agent/manifest.ts`). The bindings module discovers
 * these via `import.meta.glob`, so adding/removing an agent is a single
 * file-level operation — no central registry edit required.
 *
 * `capabilities` are the source of truth for what tools the agent may call
 * server-side; they're seeded into `agents.capabilities` and the action
 * dispatcher checks `requires` against this column.
 */
import type { AgentId } from "./registry";

export type ToolFn = (params?: Record<string, unknown>) => Promise<string>;
export type ToolsHook = () => Record<string, ToolFn>;
export type ContextLoaderKey =
  | "default"
  | "routine"
  | "progress"
  | "wake"
  | "meditation"
  | "wellbeing"
  | "habit"
  | "reflection";

/** Stable string identifiers for capability gating. */
export type AgentCapability =
  // user data
  | "profile.read"
  | "profile.write"
  | "preferences.read"
  | "preferences.write"
  // routines
  | "routines.read"
  | "routines.write"
  // progress
  | "progress.read"
  | "progress.write"
  // analytics
  | "analytics.read"
  // agent spine (mapping-driven)
  | "agent_questions.read"
  | "agent_answers.write"
  | "agent_session.end"
  // wellbeing
  | "wellbeing.read"
  // shared reflection journal (one row per day, every agent may append)
  | "reflection.write"
  // feedback (uses TanStack server fn, not actions.ts — listed for completeness)
  | "feedback.write";

export interface AgentManifest {
  /** Stable agent key (matches `public.agents.key`). */
  key: AgentId;
  /** React hook exposing this agent's client-side tool surface. */
  useTools: ToolsHook;
  /**
   * Capabilities granted to this agent. Seeded into `agents.capabilities`
   * by the migration; the source of truth at runtime is the DB column.
   */
  capabilities: AgentCapability[];
  /**
   * Context loaders to compose for this agent. The default loader is always
   * included implicitly. Order is preserved in the merged context object.
   */
  contextLoaders?: ContextLoaderKey[];
}
