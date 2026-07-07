import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { useAuthReady } from "@/hooks/useAuthReady";
import { RecomputeButton } from "@/features/analytics";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useUserTier } from "@/hooks/useUserTier";
import { tierRegistry } from "@/config/tiers";
import { useDataSync } from "@/hooks/useDataSync";
import { cn } from "@/lib/utils";
import { stagger, fadeUp } from "@/lib/motion";
import { Clock } from "@/components/Clock";
import {
  browserTimezone,
  currentWeekStartIso,
  shiftIsoDate,
  weekStartIso,
} from "@/lib/local-date";
import {
  AnalyticsBundleProvider,
  useAnalyticsBundleContext,
} from "@/modules/analytics/AnalyticsBundleContext";
import { getActiveEngines } from "@/modules/analytics/engine-registry";
import { SubscriptionGate } from "@/components/SubscriptionGate";

// Analytics page navigates by calendar week (Mon → Sun). The `week` param
// is the Monday ISO date of the week being viewed. Defaults to the current
// local week. Cards on the page are designed around a 7-day window, so
// the rangeDays prop they receive is always 7.
const WEEK_RANGE_DAYS = 7;

const searchSchema = z.object({
  week: fallback(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), currentWeekStartIso()).default(
    () => currentWeekStartIso(),
  ),
});

type AnalyticsSearch = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/analytics")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Insights, Patterns & rhythm" },
      {
        name: "description",
        content: "Insights, trends and patterns derived from your daily progress logs.",
      },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { ready, user } = useAuthReady();
  const navigate = useNavigate();
  const { week } = Route.useSearch();
  // Defensive: ensure the URL value lines up with a Monday. If somebody
  // hand-edits the param to a mid-week date we silently snap to that
  // week's Monday.
  const weekStart = weekStartIso(week);

  useEffect(() => {
    if (ready && !user) {
      void navigate({ to: "/auth" });
    }
  }, [ready, user, navigate]);

  if (!ready || !user) {
    return (
      <AppShell>
        <section className="mx-auto min-h-[100dvh] max-w-lg px-4 pb-8 pt-6">
          <div className="mt-8 flex justify-center py-10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </section>
      </AppShell>
    );
  }

  return (
    <AnalyticsBundleProvider
      rangeDays={WEEK_RANGE_DAYS}
      weekStart={weekStart}
      enabled={Boolean(ready && user)}
    >
      <AnalyticsPageContent userId={user?.id ?? null} />
    </AnalyticsBundleProvider>
  );
}

function AnalyticsPageContent({ userId }: { userId: string | null }) {
  const {
    error,
    reload,
    expandedSection,
    toggleSection,
    isRefreshing,
    weekStart,
    firstLogIso,
  } = useAnalyticsBundleContext();
  const { isAgentEnabled } = useEnabledAgents();
  const archieEnabled = isAgentEnabled("analytics_agent");
  const navigate = useNavigate();
  const engines = getActiveEngines();

  // Cross-page sync: progress/support saves on Home/Progress/Voice all
  // dispatch ARIA_DATA_CHANGED. Re-fetch the bundle (which includes any
  // freshly written analytics_results / analytics_insights) and let the
  // SectionRhythmHero refresh itself via its own useDataSync.
  useDataSync({
    enabled: Boolean(userId),
    onRefresh: reload,
    realtime: {
      userId,
      tables: [
        "progress_logs",
        "analytics_insights",
        "analytics_results",
        "analytics_observations",
      ],
    },
    debounceMs: 600,
  });

  const onWeekChange = (nextWeek: string) => {
    void navigate({
      to: "/analytics",
      search: (prev: AnalyticsSearch) => ({ ...prev, week: nextWeek }),
      replace: true,
    });
  };

  const heroSelector = (
    <WeekSelectorBar
      weekStart={weekStart}
      firstLogIso={firstLogIso}
      onWeekChange={onWeekChange}
      isRefreshing={isRefreshing}
    />
  );

  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-8">
          <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
          <motion.section variants={fadeUp}>
              <div className="rounded-2xl bg-gradient-to-br from-[hsl(220,80%,45%)] via-[hsl(30,90%,55%)] to-[hsl(25,95%,50%)]">
                <div className="relative overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl p-5">
                  {archieEnabled ? (
                    <Link
                      to="/agents/$slug"
                      params={{ slug: "archie" }}
                      className="relative z-10 block transition-all duration-300 hover:-translate-y-[1px]"
                    >
                      <ArchieHeroTitle />
                    </Link>
                  ) : (
                    <div className="relative z-10">
                      <ArchieHeroTitle />
                    </div>
                  )}
                  <div className="relative z-10 mt-2">{heroSelector}</div>
                  <div className="absolute -top-10 -right-10 h-28 w-28 rounded-full bg-[hsl(25,95%,55%)]/10 blur-2xl" />
                  <div className="absolute -bottom-8 -left-8 h-20 w-20 rounded-full bg-[hsl(40,92%,55%)]/10 blur-2xl" />
                </div>
              </div>
            </motion.section>

            {error ? (
              <motion.section variants={fadeUp}>
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 text-xs text-rose-500">
                  {error}
                </div>
              </motion.section>
            ) : null}

            {engines.map((engine) => {
              const sorted = engine.sections.slice().sort((a, b) => a.order - b.order);
              const renderSection = (section: (typeof sorted)[number]) => {
                const SectionComponent = section.component;
                return (
                  <motion.section key={`${engine.id}:${section.id}`} variants={fadeUp}>
                    <SectionComponent
                      rangeDays={WEEK_RANGE_DAYS}
                      expandedSection={expandedSection}
                      toggleSection={toggleSection}
                    />
                  </motion.section>
                );
              };
              const open = sorted.filter((s) => !s.requiredTier);
              const gated = sorted.filter((s) => s.requiredTier);
              const gateTier = gated[0]?.requiredTier;
              return (
                <div key={engine.id} className="contents">
                  {open.map(renderSection)}
                  {gated.length > 0 && gateTier ? (
                    <SubscriptionGate requiredTier={gateTier}>
                      <div className="space-y-4">{gated.map(renderSection)}</div>
                    </SubscriptionGate>
                  ) : null}
                </div>
              );
            })}

            <motion.section variants={fadeUp} className="flex justify-center pt-2">
              <RecomputeButton onDone={reload} />
            </motion.section>
          </motion.div>
        </section>
      </div>
    </AppShell>
  );
}

function ArchieHeroTitle() {
  const { tier } = useUserTier();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-white">
            archie
          </h1>
          <p className="text-[11px] mt-0.5 text-white/70 truncate">
            Your daily rhythm analytics
          </p>
        </div>
        <p className="shrink-0 text-[10px] font-medium uppercase tracking-widest text-white/50">
          Daily Rhythm
        </p>
      </div>
      <div className="flex items-center justify-between">
        <Clock className="text-[10px] text-white/70" />
        <span className="backdrop-blur-sm px-2.5 py-1 rounded-full text-[8px] font-medium uppercase tracking-wider border whitespace-nowrap bg-white/10 text-white/80 border-white/15">
          {tierRegistry[tier]?.name ?? tier}
        </span>
      </div>
    </div>
  );
}

function WeekSelectorBar({
  weekStart,
  firstLogIso,
  onWeekChange,
  isRefreshing,
}: {
  weekStart: string | null;
  firstLogIso: string | null;
  onWeekChange: (nextWeek: string) => void;
  isRefreshing?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const tz = browserTimezone();
  const currentWeek = mounted ? currentWeekStartIso(tz) : null;
  const activeWeek = weekStart ?? currentWeek;
  const firstWeek = firstLogIso ? weekStartIso(firstLogIso) : null;

  const canGoPrev = Boolean(activeWeek && firstWeek && activeWeek > firstWeek);
  const canGoNext = Boolean(activeWeek && currentWeek && activeWeek < currentWeek);
  const isThisWeek = Boolean(activeWeek && currentWeek && activeWeek === currentWeek);

  const weekLabel = (() => {
    if (!mounted || !activeWeek) return "\u00A0";
    const start = new Date(`${activeWeek}T00:00:00`);
    const end = new Date(`${shiftIsoDate(activeWeek, 6)}T00:00:00`);
    const sameYear = start.getFullYear() === end.getFullYear();
    const startFmt = sameYear ? "d MMM" : "d MMM yyyy";
    return `${format(start, startFmt)} – ${format(end, "d MMM yyyy")}`;
  })();

  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <button
        type="button"
        disabled={!canGoPrev}
        aria-label="Previous week"
        title={canGoPrev ? "Previous week" : "No earlier logs"}
        onClick={() => {
          if (!canGoPrev || !activeWeek) return;
          onWeekChange(shiftIsoDate(activeWeek, -7));
        }}
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15",
          !canGoPrev && "opacity-30 cursor-not-allowed hover:bg-transparent",
        )}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center">
        <span className="text-[11px] font-medium text-white/90">{weekLabel}</span>
        {isThisWeek ? (
          <span className="text-[9px] uppercase tracking-wider text-white/50">
            This week
          </span>
        ) : null}
        {isRefreshing ? (
          <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wider text-white/50">
            <span className="h-1 w-1 animate-pulse rounded-full bg-white/50" />
            refreshing
          </span>
        ) : null}
      </div>
      <button
        type="button"
        disabled={!canGoNext}
        aria-label="Next week"
        title={canGoNext ? "Next week" : "No future weeks"}
        onClick={() => {
          if (!canGoNext || !activeWeek) return;
          onWeekChange(shiftIsoDate(activeWeek, 7));
        }}
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15",
          !canGoNext && "opacity-30 cursor-not-allowed hover:bg-transparent",
        )}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
