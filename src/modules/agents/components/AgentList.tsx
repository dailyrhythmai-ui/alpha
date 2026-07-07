import type { Agent } from "@/mock/types";
import { AgentCard, getAgentDisplayStatus } from "./AgentCard";
import type { AgentDisplayStatus } from "./AgentStatusBadge";

const statusOrder: AgentDisplayStatus[] = ["active", "experimental", "coming_soon", "deprecated"];

// Explicit display order for active agents on /agents.
const ACTIVE_ORDER: string[] = [
  "main_agent",
  "analytics_agent",
  "feedback_agent",
  "wake_up_agent",
  "habit_agent",
  "wellbeing_agent",
  "meditation_agent",
];

// Agents that should be visually demoted (greyed out) in the list view —
// either because they aren't directly tappable yet (onboarding) or because
// they're a duplicate surface of an already-listed agent (support = aria).
const FORCE_COMING_SOON = new Set<string>(["support_agent"]);

export function AgentList({ agents }: { agents: Agent[] }) {
  const grouped = statusOrder.reduce<Record<AgentDisplayStatus, Agent[]>>(
    (acc, status) => {
      acc[status] = agents.filter((agent) => {
        const effective = FORCE_COMING_SOON.has(agent.key)
          ? "coming_soon"
          : getAgentDisplayStatus(agent.status);
        return effective === status;
      });
      return acc;
    },
    { active: [], experimental: [], coming_soon: [], deprecated: [] },
  );

  const orderIndex = (key: string) => {
    const idx = ACTIVE_ORDER.indexOf(key);
    return idx === -1 ? ACTIVE_ORDER.length : idx;
  };
  grouped.active.sort((a, b) => orderIndex(a.key) - orderIndex(b.key));

  return (
    <div className="space-y-6">
      {statusOrder.map((status) => {
        const items = grouped[status];
        if (!items.length) return null;

        return (
          <section key={status} className="space-y-3">
            <div className="space-y-3">
              {items.map((agent) => (
                <AgentCard key={agent.id} agent={agent} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
