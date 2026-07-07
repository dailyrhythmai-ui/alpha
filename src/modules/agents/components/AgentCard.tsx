import type { ElementType } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bot, Layers, MessageSquare, Mic } from "lucide-react";
import { toast } from "sonner";
import { GradientOrb } from "@/components/GradientOrb";
import type { Agent } from "@/mock/types";
import { AGENT_REGISTRY, type AgentId } from "@/modules/agents/registry";
import { AgentStatusBadge, type AgentDisplayStatus } from "./AgentStatusBadge";

const modeIcons: Record<Agent["mode"], ElementType> = {
  voice: Mic,
  text: MessageSquare,
  multimodal: Layers,
  autonomous: Bot,
};

const tierStyles: Record<Agent["tier"], string> = {
  free: "bg-muted text-muted-foreground",
  plus: "bg-primary/10 text-primary",
  pro: "bg-secondary text-secondary-foreground",
  ultra: "bg-accent text-accent-foreground",
};

export function getAgentDisplayStatus(status: Agent["status"]): AgentDisplayStatus {
  if (status === "active") return "active";
  if (status === "error") return "deprecated";
  return "coming_soon";
}

/**
 * Resolve the slug for `/agents/$slug` from the static registry.
 * Returns null when the agent isn't registered (e.g. shell/coming-soon agents).
 */
function getAgentSlug(agentKey: Agent["key"]): string | null {
  const config = AGENT_REGISTRY[agentKey as AgentId];
  if (!config) return null;
  const match = config.route.match(/^\/agents\/([^/]+)$/);
  return match ? match[1] : null;
}

export function AgentCard({ agent }: { agent: Agent }) {
  const navigate = useNavigate();
  const displayStatus = getAgentDisplayStatus(agent.status);
  const slug = getAgentSlug(agent.key);
  const isAvailable = displayStatus === "active" && slug !== null;
  const ModeIcon = modeIcons[agent.mode];
  const orbVariant = agent.orbVariant === "paused" ? "default" : agent.orbVariant;
  const displayName = agent.name;
  const displayTagline = agent.tagline;

  const handleTap = () => {
    if (!isAvailable || !slug) {
      toast.info(`${displayName} is coming soon`);
      return;
    }
    navigate({ to: "/agents/$slug", params: { slug } });
  };

  return (
    <button
      type="button"
      onClick={handleTap}
      className={`glass-card flex w-full items-center gap-4 p-4 text-left transition-opacity ${
        !isAvailable ? "pointer-events-none opacity-70 blur-md" : "active:scale-[0.98]"
      }`}
    >
      <GradientOrb className="h-10 w-10 flex-shrink-0" variant={orbVariant} glow={false} />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
          <ModeIcon className="h-3 w-3 flex-shrink-0 text-muted-foreground/50" />
        </div>
        <p className="truncate text-xs text-muted-foreground">{displayTagline}</p>
        <div className="flex flex-wrap items-center gap-2">
          <AgentStatusBadge status={displayStatus} />
          <span
            className={`rounded-full px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wider ${tierStyles[agent.tier]}`}
          >
            {agent.tier}
          </span>
        </div>
      </div>
    </button>
  );
}
