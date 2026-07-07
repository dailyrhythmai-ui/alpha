import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { SectionHeading } from "@/components/QuestionCard";
import { useRouter } from "@tanstack/react-router";
import { getProgressPlan, getProgressLogsForDate } from "@/server/features/progress.functions";
import {
  groupQuestionsBySection,
  useProgressAnswers,
  SectionPanel,
  CompletionBar,
} from "@/features/progress";
import type { QuestionPlanItem } from "@/features/onboarding/types";
import type { ProgressLogRow } from "@/features/progress/types";
import { MoodNowCard } from "@/features/wellbeing";
import { EntryListCard } from "@/features/wellbeing/components/EntryListCard";
import { ProfileNeededBanner } from "@/features/wellbeing/components/ProfileNeededBanner";
import {
  todayIsoInZone,
  shiftIsoDate,
  browserTimezone,
  previousWeekStartIso,
} from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { useDataSync } from "@/hooks/useDataSync";
import { useAuthReady } from "@/hooks/useAuthReady";
import { warnIfSectionOrderDrift } from "@/features/analytics";
import { ensurePillarAgentsRegistered } from "@/modules/agents/registerAll";
import {
  isQuestionOwnedByCard,
  progressCardsForSection,
} from "@/modules/agents/progress-card-registry";
import { HabitProgressCard } from "@/features/habits/components/HabitProgressCard";
import { MeditationProgressCard } from "@/features/meditation/components/MeditationProgressCard";

// Side-effect: wire every pillar agent's home/progress cards into the
// registries the first time the progress route mounts.
ensurePillarAgentsRegistered();

// TEMP: visually disable these sections on /progress (still rendered, but
// dimmed + non-interactive + "Coming soon" pill). Remove from the set to
// re-enable.
const DISABLED_SECTIONS = new Set<string>();

function formatDateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const today = todayIsoInZone();
  if (iso === today) return "Today";
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

const searchSchema = z.object({
  // IMPORTANT: pass functions (not literal values) so today's date is
  // recomputed on every parse instead of being frozen at module load.
  // Without this, a tab opened (or SSR bundle built) on Thursday would keep
  // defaulting `/progress` to Thursday forever.
  date: fallback(
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    todayIsoInZone(),
  ).default(() => todayIsoInZone()),
});

type ProgressSearch = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/progress")({
  validateSearch: zodValidator(searchSchema),
  component: ProgressPage,
  errorComponent: ProgressError,
});

function ProgressError({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const message =
    error instanceof Error && error.message && error.message !== "[object Response]"
      ? error.message
      : "Something went wrong loading your progress. Please try again.";
  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[60dvh] w-full max-w-lg flex-col items-start gap-4 px-4 pt-10">
          <h1 className="text-2xl font-semibold text-foreground">Progress</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-xl border border-primary/30 bg-primary/15 px-4 py-2 text-sm font-semibold text-primary"
          >
            Try again
          </button>
        </section>
      </div>
    </AppShell>
  );
}

function ProgressPage() {
  const { date } = Route.useSearch();
  const navigate = useNavigate({ from: "/progress" });
  const { ready, user } = useAuthReady();

  const [questions, setQuestions] = useState<QuestionPlanItem[]>([]);
  const [logs, setLogs] = useState<ProgressLogRow[]>([]);
  const [derivedStatus, setDerivedStatus] = useState<{
    hydration: "good" | "okay" | "bad" | null;
    nutrition: "good" | "okay" | "bad" | null;
    activity: "good" | "okay" | "bad" | null;
  }>({ hydration: null, nutrition: null, activity: null });
  const [loading, setLoading] = useState(true);
  const tz = browserTimezone();

  const fetchAll = useCallback(async (logDate: string, opts: { showSkeleton: boolean }) => {
    if (opts.showSkeleton) setLoading(true);
    try {
      const [plan, logsResult] = await Promise.all([
        callAuthedServerFn(getProgressPlan),
        callAuthedServerFn(getProgressLogsForDate, { data: { log_date: logDate } }),
      ]);
      const planQuestions = plan?.enabled ? (plan.questions as QuestionPlanItem[]) : [];
      // Runtime guard: backend question_set_items must group sections in the
      // canonical Wake → Work → Wellness → Wind Down → Sleep → Reflection order.
      if (planQuestions.length > 0) {
        warnIfSectionOrderDrift(
          planQuestions.map((q) => ({
            order_index: q.order_index,
            section: typeof q.metadata.section === "string" ? q.metadata.section : null,
          })),
        );
      }
      setQuestions(planQuestions);
      setLogs((logsResult?.logs ?? []) as ProgressLogRow[]);
      setDerivedStatus(
        (logsResult?.derivedStatus as {
          hydration: "good" | "okay" | "bad" | null;
          nutrition: "good" | "okay" | "bad" | null;
          activity: "good" | "okay" | "bad" | null;
        }) ?? { hydration: null, nutrition: null, activity: null },
      );
    } catch (err) {
      console.error("[progress] failed to load", err);
      if (opts.showSkeleton) {
        setQuestions([]);
        setLogs([]);
        setDerivedStatus({ hydration: null, nutrition: null, activity: null });
      }
    } finally {
      if (opts.showSkeleton) setLoading(false);
    }
  }, []);

  const load = useCallback(
    (logDate: string) => fetchAll(logDate, { showSkeleton: true }),
    [fetchAll],
  );
  const refresh = useCallback(
    (logDate: string) => fetchAll(logDate, { showSkeleton: false }),
    [fetchAll],
  );

  useEffect(() => {
    void load(date);
  }, [date, load]);

  // Keep the page in sync with writes from anywhere (Aria voice, Home,
  // Profile, another tab). Ignore our own `source: "progress"` events so
  // the in-flight optimistic state in useProgressAnswers isn't trampled.
  useDataSync({
    enabled: Boolean(ready && user),
    onRefresh: () => void refresh(date),
    realtime: {
      userId: user?.id,
      tables: [
        "progress_logs",
        "agent_routines",
        "user_preferences",
        "user_profiles",
        "agent_daily_metrics",
      ],
    },
    ignoreSources: ["progress"],
  });

  // Midnight rollover: if the user was viewing "today" and local "today" has
  // moved on (tab left open overnight), bump the URL forward so saves go to
  // the new day. We only auto-correct when the currently selected date
  // EQUALS the previously-observed "today" — never when the user has
  // intentionally navigated back to a past day.
  const lastTodayRef = useRef<string>(todayIsoInZone(tz));
  useEffect(() => {
    const check = () => {
      const now = todayIsoInZone(tz);
      const prevToday = lastTodayRef.current;
      if (now !== prevToday && date === prevToday) {
        lastTodayRef.current = now;
        navigate({ search: (prev: ProgressSearch) => ({ ...prev, date: now }) });
      } else {
        lastTodayRef.current = now;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") check();
    };
    const interval = window.setInterval(check, 30_000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
    };
  }, [date, navigate, tz]);

  const { answers, setAnswer, metaByKey } = useProgressAnswers({
    questions,
    logs,
    logDate: date,
    tz,
  });

  const sections = groupQuestionsBySection(questions);
  const isToday = date === todayIsoInZone();
  // Allow editing logs up to 7 days back from today. Forward navigation
  // beyond today is never permitted (the midnight-rollover effect bumps
  // the URL forward automatically when local "today" advances).
  const today = todayIsoInZone(tz);
  // Edit lock: only allow viewing/editing days in the current OR previous
  // week (Mon→Sun). Older days are not navigable from the day strip.
  const minDate = previousWeekStartIso(tz);
  const canGoPrev = date > minDate;
  const canGoNext = date < today;

  // Hide sections whose questions are ALL owned by registered progress
  // cards (e.g. the legacy "Other" bucket that only contains
  // `prg_habit_completion`). The Habit card is rendered as its own
  // standalone block between Wake Up and Work below.
  const visibleSections = sections.filter(
    (s) => !s.questions.every((q) => isQuestionOwnedByCard(q)),
  );

  const goPrev = () =>
    navigate({ search: (prev: ProgressSearch) => ({ ...prev, date: shiftIsoDate(date, -1) }) });
  const goNext = () =>
    navigate({ search: (prev: ProgressSearch) => ({ ...prev, date: shiftIsoDate(date, 1) }) });

  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-6 px-4 pt-7 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
          <header className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">
                Progress
              </p>
              <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-foreground">
                How is today going?
              </h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Talk to aria to help you track your daily rhythm and reflect on your day.
              </p>
            </div>

            <div className="glass-card flex items-center justify-between gap-2 p-1.5">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={goPrev}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <span className="flex max-w-full items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="truncate">{formatDateLabel(date)}</span>
                  {isToday ? (
                    <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
                      Live
                    </span>
                  ) : null}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
                  {date}
                </span>
              </div>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={goNext}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                aria-label="Next day"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </header>

          {visibleSections.length > 0 ? (
            <CompletionBar sections={visibleSections} answers={answers} />
          ) : null}

          {loading && questions.length === 0 ? (
            <div className="glass-card p-6 text-center text-sm text-muted-foreground">Loading…</div>
          ) : sections.length === 0 ? (
            <div className="glass-card p-6 text-center text-sm text-muted-foreground">
              No progress questions configured yet.
            </div>
          ) : (
            visibleSections.flatMap((section, sIdx) => {
              const isWellness = section.section === "Wellness";
              const isDisabled = DISABLED_SECTIONS.has(section.section);
              // Wellness section is fully owned by the Hydration / Nutrition /
              // Activity / Mood cards below. All raw wellness questions are
              // intentionally hidden — Aria + the card "Add" buttons still
              // write to the underlying prg_* keys.
              //
              // Pillar-agent cards (registered via
              // `src/features/<agent>/register.ts`) own specific subsets of
              // questions. The route asks the progress-card registry which
              // cards apply to this section, hides their owned questions
              // from the generic panel, and renders the cards below.
              const cards = progressCardsForSection(section.questions);
              const panelQuestions = isWellness
                ? []
                : section.questions.filter((q) => !isQuestionOwnedByCard(q));
              const headingCount = isWellness ? 4 : panelQuestions.length + cards.length;
              const sectionNode = (
                <motion.div
                  key={section.section}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: sIdx * 0.04 }}
                  className="space-y-3"
                  aria-disabled={isDisabled || undefined}
                >
                  <div className="flex items-center gap-2">
                    <SectionHeading label={section.section} count={headingCount} />
                    {isDisabled ? (
                      <span className="text-[11px] text-muted-foreground/80 whitespace-nowrap truncate">
                        Coming soon
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={
                      isDisabled
                        ? "space-y-3 opacity-40 blur-[2px] pointer-events-none select-none"
                        : "space-y-3"
                    }
                  >
                    {isWellness ? (
                      <div className="space-y-3">
                        <ProfileNeededBanner />
                        <EntryListCard
                          kind="hydration"
                          logDate={date}
                          readOnly={false}
                          derivedStatus={derivedStatus.hydration}
                        />
                        <EntryListCard
                          kind="nutrition"
                          logDate={date}
                          readOnly={false}
                          derivedStatus={derivedStatus.nutrition}
                        />
                        <EntryListCard
                          kind="activity"
                          logDate={date}
                          readOnly={false}
                          derivedStatus={derivedStatus.activity}
                        />
                        {isToday ? <MoodNowCard variant="progress" /> : null}
                      </div>
                    ) : null}
                    {panelQuestions.length > 0 ? (
                      <SectionPanel
                        questions={panelQuestions}
                        answers={answers}
                        setAnswer={setAnswer}
                        metaByKey={metaByKey}
                      />
                    ) : null}
                    {cards.map((c) => (
                      <c.Render
                        key={c.id}
                        section={section.section}
                        logDate={date}
                        isToday={isToday}
                      />
                    ))}
                  </div>
                </motion.div>
              );

              // Inject the standalone Habit block right after Wake Up so it
              // sits between Wake Up and Work in the rendered list.
              if (section.section === "Wake Up") {
                return [
                  sectionNode,
                  <motion.div
                    key="__habit_standalone"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: (sIdx + 0.5) * 0.04 }}
                    className="space-y-3"
                  >
                    <SectionHeading label="Habit" count={1} />
                    <div className="space-y-3">
                      <HabitProgressCard />
                    </div>
                  </motion.div>,
                ];
              }
              if (section.section === "Wind Down") {
                return [
                  sectionNode,
                  <motion.div
                    key="__meditation_standalone"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: (sIdx + 0.5) * 0.04 }}
                    className="space-y-3"
                  >
                    <SectionHeading label="Meditation" count={1} />
                    <div className="space-y-3">
                      <MeditationProgressCard
                        section="Meditation"
                        logDate={date}
                        isToday={isToday}
                      />
                    </div>
                  </motion.div>,
                ];
              }
              return [sectionNode];
            })
          )}
        </section>
      </div>
    </AppShell>
  );
}
