import type { AgentRecord } from "@/server/agents/agents.functions";
import type { Agent, AgentKey, AgentMode, AgentProvider, AgentTier, Status } from "@/mock/types";
import type { OrbVariant } from "@/components/GradientOrb";

const ORB_VARIANTS: ReadonlySet<OrbVariant> = new Set([
  "default",
  "orange",
  "gold",
  "lavender",
  "magenta",
  "indigo",
  "grey",
] as const satisfies readonly OrbVariant[]);

const TIERS: ReadonlySet<AgentTier> = new Set(["free", "plus", "pro", "ultra"]);
const MODES: ReadonlySet<AgentMode> = new Set(["voice", "text", "multimodal", "autonomous"]);
const PROVIDERS: ReadonlySet<AgentProvider> = new Set([
  "elevenlabs",
  "openai",
  "custom",
  "lovable_ai",
]);
const STATUSES: ReadonlySet<Status> = new Set([
  "active",
  "draft",
  "paused",
  "error",
  "shell",
  "not_configured",
]);

/**
 * Maps a DB agent row to the UI `Agent` shape.
 *
 * Conventions:
 * - `tool_count` is derived (`tools.length`) — never persisted, to avoid drift.
 * - `scope` is hard-coded to "global" until org-scoped agents land.
 * - Unknown enum values fall back to safe defaults.
 */
export function dbAgentToUiAgent(row: AgentRecord): Agent {
  const orbVariant =
    row.orb_variant && ORB_VARIANTS.has(row.orb_variant as OrbVariant)
      ? (row.orb_variant as OrbVariant)
      : "default";
  const tier = row.tier && TIERS.has(row.tier as AgentTier) ? (row.tier as AgentTier) : "free";
  const mode = row.mode && MODES.has(row.mode as AgentMode) ? (row.mode as AgentMode) : "voice";
  const provider = PROVIDERS.has(row.provider as AgentProvider)
    ? (row.provider as AgentProvider)
    : "custom";
  const status = STATUSES.has(row.status as Status) ? (row.status as Status) : "draft";

  return {
    id: row.id,
    key: row.key as AgentKey,
    name: row.name,
    persona: row.persona ?? "",
    tagline: row.tagline ?? "",
    description: row.description ?? "",
    scope: "global",
    status,
    orbVariant,
    channels: row.channels,
    inputTypes: row.input_types,
    toolCount: row.tools.length,
    tier,
    mode,
    provider,
  };
}
