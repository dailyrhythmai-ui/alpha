import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { AgentList } from "@/modules/agents/components/AgentList";
import { listAgents } from "@/server/agents/agents.functions";
import { dbAgentToUiAgent } from "@/features/agents";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export const Route = createFileRoute("/agents/")({
  head: () => ({
    meta: [
      { title: "Agents, Daily Rhythm" },
      {
        name: "description",
        content: "Meet your AI companions and manage agent connections.",
      },
    ],
  }),
  component: AgentsIndexPage,
});

function AgentsIndexPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["agents", "list"],
    queryFn: async () => (await callAuthedServerFn(listAgents)) ?? [],
  });
  const agents = Array.isArray(data) ? data.map(dbAgentToUiAgent) : [];
  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto w-full max-w-lg px-4 pb-8 pt-8 min-h-[100dvh]">
          <Link
            to="/settings"
            className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground active:opacity-60"
          >
            <ChevronLeft className="h-4 w-4" />
            Settings
          </Link>
          <h1 className="mb-1 text-2xl font-bold text-foreground">Agents</h1>
          <p className="mb-6 text-sm text-muted-foreground">Your AI companions, tap to connect</p>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading agents…</p>
          ) : error ? (
            <p className="text-sm text-destructive">Agents are unavailable right now.</p>
          ) : (
            <AgentList agents={agents} />
          )}
        </section>
      </div>
    </AppShell>
  );
}
