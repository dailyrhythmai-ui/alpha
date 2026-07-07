import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { TalkShell } from "@/components/agents/TalkShell";
import { AgentQuickActions } from "@/components/agents/AgentQuickActions";
import { useActiveAgent } from "@/contexts/ActiveAgentContext";
import { AGENT_REGISTRY, type AgentId } from "@/modules/agents/registry";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";

function findAgentBySlug(slug: string): AgentId | null {
  const target = `/agents/${slug}`;
  const match = (Object.values(AGENT_REGISTRY) as Array<(typeof AGENT_REGISTRY)[AgentId]>).find(
    (config) => config.route === target,
  );
  return match ? match.id : null;
}

export const Route = createFileRoute("/agents/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug}, Agent` },
      { name: "description", content: `Talk to ${params.slug}.` },
    ],
  }),
  component: AgentSlugPage,
  notFoundComponent: AgentNotFound,
});

function AgentSlugPage() {
  const { slug } = Route.useParams();
  const agentKey = findAgentBySlug(slug);
  const { enabledAgents } = useEnabledAgents();
  const { activeAgentId, mode: activeMode, endAgent } = useActiveAgent();
  const [mode, setMode] = useState<"voice" | "text">(() =>
    activeAgentId === agentKey ? activeMode : "voice",
  );

  if (!agentKey) return <AgentNotFound />;

  if (enabledAgents === null) {
    return (
      <AppShell>
        <div className="bg-app-gradient min-h-[100dvh]">
          <div className="flex min-h-[60vh] items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!enabledAgents.has(agentKey)) {
    return <AgentNotFound />;
  }

  const handleToggleMode = () => {
    if (activeAgentId === agentKey) {
      void endAgent();
    }
    setMode((m) => (m === "voice" ? "text" : "voice"));
  };

  return (
    <AppShell>
      <div className="bg-app-gradient h-[calc(100dvh-var(--app-shell-nav-offset))] overflow-hidden flex flex-col">
        <TalkShell
          agentKey={agentKey}
          mode={mode}
          footerSlot={
            <AgentQuickActions
              agentKey={agentKey}
              mode={mode}
              onToggleMode={handleToggleMode}
              showExtras
            />
          }
        />
      </div>
    </AppShell>
  );
}

function AgentNotFound() {
  return (
    <AppShell>
      <div className="bg-app-gradient min-h-[100dvh]">
        <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-3 px-4 text-center">
          <h1 className="text-lg font-semibold text-foreground">Agent not available</h1>
          <p className="text-sm text-muted-foreground">This agent isn't enabled yet.</p>
          <Link to="/agents" className="text-sm text-primary underline">
            Back to agents
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
