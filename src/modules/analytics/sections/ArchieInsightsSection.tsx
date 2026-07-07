import { memo, useMemo, lazy, Suspense } from "react";
import { useAnalyticsBundleContext } from "../AnalyticsBundleContext";
import type { AnalyticsSectionProps } from "../engine-registry";
import {
  getAnalyticsCards,
} from "@/modules/analytics/agent-registry";
import { ensureAnalyticsCardsRegistered } from "@/modules/analytics/registerCards";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";

// Wire the registry once on module load (idempotent).
ensureAnalyticsCardsRegistered();

// Heavy components — code-split so the initial /analytics chunk stays small.
// Both render below the fold of the page's primary content.
const InsightHeroCard = lazy(() =>
  import("@/features/analytics/components/InsightHeroCard").then((m) => ({
    default: m.InsightHeroCard,
  })),
);
const InsightsHistoryCard = lazy(() =>
  import("@/features/analytics/components/InsightsHistoryCard").then((m) => ({
    default: m.InsightsHistoryCard,
  })),
);

function CardFallback() {
  return (
    <div className="rounded-2xl bg-card/40 p-5 backdrop-blur-sm">
      <div className="h-4 w-24 animate-pulse rounded bg-muted/60" />
      <div className="mt-3 h-24 w-full animate-pulse rounded-xl bg-muted/40" />
    </div>
  );
}

export const ArchieInsightsSection = memo(function ArchieInsightsSection({
  rangeDays,
  expandedSection,
  toggleSection,
}: AnalyticsSectionProps) {
  const { bundle, loading } = useAnalyticsBundleContext();
  const { isAgentEnabled } = useEnabledAgents();

  const insights = bundle?.insights ?? [];

  // Drive the pillar list from the registry. Filter out cards whose owning
  // agent is disabled — built-ins (`agentKey === null`) always render.
  const cards = useMemo(() => {
    return getAnalyticsCards().filter((c) => {
      if (c.agentKey && !isAgentEnabled(c.agentKey)) return false;
      if (c.enabled && !c.enabled(bundle)) return false;
      return true;
    });
  }, [bundle, isAgentEnabled]);

  if (loading && !bundle) {
    return (
      <div className="flex justify-center py-10">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-6 sm:pt-8">
      <Suspense fallback={<CardFallback />}>
        <InsightHeroCard insights={insights} />
      </Suspense>

      {cards.map(({ id, Render }) => (
        <Render
          key={id}
          bundle={bundle}
          rangeDays={rangeDays}
          expandedSection={expandedSection}
          toggleSection={toggleSection}
        />
      ))}

      <Suspense fallback={<CardFallback />}>
        <InsightsHistoryCard insights={insights} />
      </Suspense>
    </div>
  );
});
