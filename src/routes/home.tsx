import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/AppShell";
import { Clock, useGreeting } from "@/components/Clock";
import { Skeleton } from "@/components/ui/skeleton";
import { getProfileBundle } from "@/server/features/profile.functions";
import { getOnboardingPlan } from "@/server/features/onboarding.functions";
import { getProgressPlan, getProgressLogsForDate } from "@/server/features/progress.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { useAuthReady } from "@/hooks/useAuthReady";
import { useDataSync } from "@/hooks/useDataSync";
import { stagger, fadeUp } from "@/lib/motion";
import { buildHomeRows } from "@/features/home/snapshot";
import { WakeSection } from "@/features/home/components/sections/WakeSection";
import { TransportSection } from "@/features/home/components/sections/TransportSection";
import { WellbeingSection } from "@/features/home/components/sections/WellbeingSection";
import { EveningSection } from "@/features/home/components/sections/EveningSection";
import type { HomeSectionContext } from "@/features/home/types";
import { buildEditablePreferences } from "@/modules/settings/registry";
import { QuickEditSheet, type QuickEditTarget } from "@/modules/settings/components/QuickEditSheet";
import type { Preference, Profile, QuestionPlanItem, Routine } from "@/features/onboarding";
import type { JsonValue } from "@/shared/types/questions";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useUserTier } from "@/hooks/useUserTier";
import { tierRegistry } from "@/config/tiers";
import { SupportHomeCard } from "@/features/support";
import { ProgressLogSheet } from "@/features/home/components/ProgressLogSheet";
import { todayIsoInZone, browserTimezone } from "@/lib/local-date";
import { formatValuePreview, resolveQuestionKind } from "@/features/questions";
import { ensurePillarAgentsRegistered } from "@/modules/agents/registerAll";
import { getHomeCards } from "@/modules/agents/home-card-registry";

// Side-effect: wire every pillar agent's home/progress cards into the
// registries the first time the home route mounts.
ensurePillarAgentsRegistered();

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [
      { title: "Home, Daily Rhythm" },
      { name: "description", content: "Your daily rhythm, check in, log, and stay on track." },
    ],
  }),
  component: HomePage,
});

interface HomeBootstrap {
  profile: Profile | null;
  preferences: Preference[];
  routines: Routine[];
  plan: QuestionPlanItem[];
  progressPlan: QuestionPlanItem[];
  todaysLogs: { question_key: string; answer: JsonValue }[];
  logDate: string;
}

const HOME_BOOTSTRAP_KEY = ["home-bootstrap"] as const;

function HomePage() {
  const { ready, user } = useAuthReady();
  const navigate = useNavigate();
  const greeting = useGreeting();
  const queryClient = useQueryClient();
  const [editTarget, setEditTarget] = useState<QuickEditTarget>(null);
  const [logTarget, setLogTarget] = useState<{
    question: QuestionPlanItem;
    current: JsonValue | null;
  } | null>(null);
  const { isAgentEnabled } = useEnabledAgents();
  const ariaEnabled = isAgentEnabled("main_agent");
  const { tier } = useUserTier();

  const { data, isLoading } = useQuery({
    queryKey: HOME_BOOTSTRAP_KEY,
    enabled: Boolean(ready && user),
    staleTime: 0,
    refetchOnWindowFocus: true,
    gcTime: 5 * 60_000,
    queryFn: async (): Promise<HomeBootstrap> => {
      // Compute today's log_date from the browser timezone so we can fan
      // out all four reads in parallel instead of waiting for the profile
      // round-trip first. The server-side timezone resolution still wins
      // when computing next_run_at etc — this just affects which day of
      // logs we fetch on initial render.
      const logDate = todayIsoInZone(browserTimezone());
      const [bundle, planResult, progressResult, logsResult] = await Promise.all([
        callAuthedServerFn(getProfileBundle),
        callAuthedServerFn(getOnboardingPlan),
        callAuthedServerFn(getProgressPlan),
        callAuthedServerFn(getProgressLogsForDate, { data: { log_date: logDate } }),
      ]);
      const profile = (bundle?.profile ?? null) as Profile | null;
      // Reconcile: if the user's stored timezone differs from the browser
      // one we used, surface the canonical date. Logs still match because
      // `log_date` is the user's local calendar day either way.
      const canonicalLogDate = todayIsoInZone(profile?.timezone ?? null);
      return {
        profile,
        preferences: (bundle?.preferences ?? []) as Preference[],
        routines: (bundle?.routines ?? []) as Routine[],
        plan: (planResult?.questions ?? []) as QuestionPlanItem[],
        progressPlan: (progressResult?.enabled
          ? progressResult.questions
          : []) as QuestionPlanItem[],
        todaysLogs: (logsResult?.logs ?? []).map(
          (l: { question_key: string; answer: JsonValue }) => ({
            question_key: l.question_key,
            answer: l.answer,
          }),
        ),
        logDate: canonicalLogDate,
      };
    },
  });

  const profile = data?.profile ?? null;
  const preferences = data?.preferences ?? [];
  const routines = data?.routines ?? [];
  const plan = data?.plan ?? [];
  const progressPlan = data?.progressPlan ?? [];
  const todaysLogs = data?.todaysLogs ?? [];
  const logDate = data?.logDate ?? todayIsoInZone(null);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
  }, [ready, user, navigate, queryClient]);

  useDataSync({
    enabled: Boolean(ready && user),
    onRefresh: () => queryClient.invalidateQueries({ queryKey: HOME_BOOTSTRAP_KEY }),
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
    ignoreSources: ["home_log"],
  });

  const patchData = (patch: (prev: HomeBootstrap) => HomeBootstrap) => {
    queryClient.setQueryData<HomeBootstrap>(HOME_BOOTSTRAP_KEY, (prev) =>
      prev ? patch(prev) : prev,
    );
  };

  const rows = useMemo(
    () => buildHomeRows(plan, preferences, profile, routines),
    [plan, preferences, profile, routines],
  );
  const rowsByKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const progressByKey = useMemo(() => new Map(progressPlan.map((q) => [q.key, q])), [progressPlan]);
  const todaysAnswerByKey = useMemo(
    () => new Map(todaysLogs.map((l) => [l.question_key, l.answer])),
    [todaysLogs],
  );
  const editablePrefs = useMemo(
    () => buildEditablePreferences(plan, preferences),
    [plan, preferences],
  );
  const editableByKey = useMemo(
    () => new Map(editablePrefs.map((item) => [item.question_key, item])),
    [editablePrefs],
  );
  const planByKey = useMemo(() => new Map(plan.map((q) => [q.key, q])), [plan]);

  const firstName = profile?.first_name || "there";

  function openRow(row: ReturnType<typeof buildHomeRows>[number]) {
    // Foundation pattern: if the setting has a value AND we have a linked
    // progress question, tap = log today; otherwise fall through to setup.
    if (row.hasValue && row.progressKey) {
      const q = progressByKey.get(row.progressKey);
      if (q) {
        setLogTarget({ question: q, current: todaysAnswerByKey.get(row.progressKey) ?? null });
        return;
      }
    }
    openEdit(row);
  }

  function openEdit(row: ReturnType<typeof buildHomeRows>[number]) {
    if (row.editor.kind === "question") {
      const item = editableByKey.get(row.editor.questionKey);
      const question = planByKey.get(row.editor.questionKey);
      if (!item || !question) return;
      setEditTarget({ label: row.label, kind: "question", item, question });
      return;
    }
    if (row.editor.kind === "profile_field") {
      const question = planByKey.get(row.editor.questionKey);
      if (!question) return;
      setEditTarget({
        label: row.label,
        kind: "profile_field",
        field: row.editor.field,
        questionKey: row.editor.questionKey,
        question,
      });
      return;
    }
    if (row.editor.kind === "routine") {
      const editor = row.editor;
      const routine = routines.find((r) => r.routine_key === editor.routineKey) ?? null;
      const question = planByKey.get(row.key);
      if (!question) return;
      setEditTarget({
        label: row.label,
        kind: "routine",
        question,
        routineKey: editor.routineKey,
        agentKey: routine?.agent_key ?? editor.agentKey,
        field: editor.field,
        routine,
      });
    }
  }

  const heroInner = (
    <>
      <div className="relative z-10 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-white">
              aria
            </h1>
            <p className="text-[11px] mt-0.5 text-white/70 truncate">
              Your personal daily rhythm assistant
            </p>
          </div>
          <p className="shrink-0 text-[10px] font-medium uppercase tracking-widest text-white/50">
            Daily Rhythm
          </p>
        </div>
        <p className="text-lg font-bold text-white">
          {greeting}, {firstName}
        </p>
        <div className="flex items-center justify-between">
          <Clock className="text-[10px] text-white/70" />
          {ariaEnabled ? (
            <span className="backdrop-blur-sm px-2.5 py-1 rounded-full text-[8px] font-medium uppercase tracking-wider border whitespace-nowrap bg-white/10 text-white/80 border-white/15">
              {tierRegistry[tier]?.name ?? tier}
            </span>
          ) : null}
        </div>
      </div>
      <div className="absolute -top-10 -right-10 h-28 w-28 rounded-full bg-baby-blue/5 blur-2xl" />
      <div className="absolute -bottom-8 -left-8 h-20 w-20 rounded-full bg-teal/5 blur-2xl" />
    </>
  );

  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-8">
          {isLoading && !data ? (
            <div className="mt-2 space-y-4">
              <Skeleton className="h-32 w-full rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-3 w-20 rounded-full" />
                <div className="grid grid-cols-2 gap-3">
                  <Skeleton className="h-28 rounded-2xl" />
                  <Skeleton className="h-28 rounded-2xl" />
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-24 rounded-full" />
                <div className="grid grid-cols-3 gap-3">
                  <Skeleton className="h-28 rounded-2xl" />
                  <Skeleton className="h-28 rounded-2xl" />
                  <Skeleton className="h-28 rounded-2xl" />
                </div>
              </div>
              <Skeleton className="h-20 w-full rounded-2xl" />
            </div>
          ) : (
            <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
              <motion.section variants={fadeUp}>
                <div className="rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]">
                  {ariaEnabled ? (
                    <Link
                      to="/agents/$slug"
                      params={{ slug: "aria" }}
                      className="relative block overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl p-5 transition-all duration-300 hover:-translate-y-[2px]"
                    >
                      {heroInner}
                    </Link>
                  ) : (
                    <div className="relative overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl p-5">
                      {heroInner}
                    </div>
                  )}
                </div>
              </motion.section>

              <div className="space-y-4">
              {(() => {
                const openWorkLocEdit = () =>
                  setEditTarget({
                    label: "Work",
                    kind: "profile_postcode",
                    postcodeField: "work_postcode",
                    locationField: "work_location",
                  });
                const openHomeLocEdit = () =>
                  setEditTarget({
                    label: "Home",
                    kind: "profile_postcode",
                    postcodeField: "home_postcode",
                    locationField: "home_location",
                  });
                const openTransportEdit = () => openPreferenceEdit("onb_transport_mode", "Travel");
                const openPreferenceEdit = (key: string, label: string) => {
                  const item = editableByKey.get(key);
                  const question = planByKey.get(key);
                  if (item && question) {
                    setEditTarget({ label, kind: "question", item, question });
                  }
                };
                const openProgressLog = (key: string) => {
                  const q = progressByKey.get(key);
                  if (!q) return;
                  setLogTarget({ question: q, current: todaysAnswerByKey.get(key) ?? null });
                };
                const labelForProgress = (key: string): string | null => {
                  const q = progressByKey.get(key);
                  const ans = todaysAnswerByKey.get(key);
                  if (!q || ans === undefined || ans === null || ans === "") return null;
                  return formatValuePreview(resolveQuestionKind(q), ans, q.options ?? []);
                };
                const ctx: HomeSectionContext = {
                  rowsByKey,
                  progressByKey,
                  todaysAnswerByKey,
                  preferences,
                  editableByKey,
                  profile,
                  openRow,
                  openEdit,
                  openProgressLog,
                  labelForProgress,
                  openWorkLocEdit,
                  openHomeLocEdit,
                  openTransportEdit,
                  openPreferenceEdit,
                };
                return (
                  <>
                    <motion.div variants={fadeUp}>
                      <WakeSection ctx={ctx} />
                    </motion.div>
                    {getHomeCards("morning")
                      .filter((c) => isAgentEnabled(c.agentKey) && (c.enabled?.(ctx) ?? true))
                      .map((c) => (
                        <motion.div key={c.id} variants={fadeUp}>
                          <c.Render ctx={ctx} />
                        </motion.div>
                      ))}
                    <motion.div variants={fadeUp}>
                      <TransportSection ctx={ctx} />
                    </motion.div>
                    <motion.div variants={fadeUp}>
                      <WellbeingSection ctx={ctx} />
                    </motion.div>
                    <motion.div variants={fadeUp}>
                      <EveningSection ctx={ctx} />
                    </motion.div>
                  </>
                );
              })()}

              {isAgentEnabled("support_agent") && (
                <motion.section variants={fadeUp}>
                  <SupportHomeCard />
                </motion.section>
              )}

              <motion.section variants={fadeUp}>
                <Link
                  to="/feedback"
                  className="w-full flex items-center gap-3 rounded-2xl border border-border/40 bg-card/60 backdrop-blur-xl p-4 text-left transition-colors hover:border-primary/30 hover:bg-primary/5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">How are we doing?</p>
                    <p className="text-xs text-muted-foreground/70 truncate">
                      Share feedback to help us improve your rhythm.
                    </p>
                  </div>
                </Link>
              </motion.section>
              </div>
            </motion.div>
          )}
        </section>
      </div>

      <QuickEditSheet
        target={editTarget}
        profile={profile}
        onClose={() => setEditTarget(null)}
        onProfilePatch={(patch) =>
          patchData((prev) => ({
            ...prev,
            profile: { ...(prev.profile ?? ({} as Profile)), ...patch } as Profile,
          }))
        }
        onRoutinePatch={(patch) =>
          patchData((prev) => {
            const idx = prev.routines.findIndex((r) => r.routine_key === patch.routine_key);
            if (idx === -1) return { ...prev, routines: [...prev.routines, patch as Routine] };
            const next = prev.routines.slice();
            next[idx] = { ...next[idx], ...patch } as Routine;
            return { ...prev, routines: next };
          })
        }
        onPreferencePatch={(patch) =>
          patchData((prev) => {
            const idx = prev.preferences.findIndex((p) => p.question_key === patch.question_key);
            if (idx === -1) return prev;
            const next = prev.preferences.slice();
            next[idx] = { ...next[idx], answer: patch.answer } as Preference;
            return { ...prev, preferences: next };
          })
        }
      />

      {logTarget ? (
        <ProgressLogSheet
          question={logTarget.question}
          logDate={logDate}
          initialValue={logTarget.current}
          onClose={() => {
            setLogTarget(null);
            queryClient.invalidateQueries({ queryKey: HOME_BOOTSTRAP_KEY });
          }}
        />
      ) : null}
    </AppShell>
  );
}
