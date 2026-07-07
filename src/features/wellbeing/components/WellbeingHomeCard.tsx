/**
 * WellbeingHomeCard — Home-page card for the Wellbeing agent.
 *
 * Mirrors the visual pattern of SupportHomeCard but is read-only summary +
 * CTA: shows three rings (hydration / calories / activity) and the daily
 * wellness score, then deep-links into the Wellbeing agent orb where the
 * user can quick-log via voice or text.
 *
 * Backend: calls the `read_wellbeing_today` app-data tool (already wired
 * in supabase/functions/_shared/actions.ts). That handler runs
 * `metrics.ts`-equivalent compute server-side and caches into
 * `agent_daily_metrics`.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Loader2,
  HeartPulse,
  ChevronRight,
  Flame,
  Settings2,
  Mic,
  Sparkles,
  Smile,
  Meh,
  Frown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ProgressRing } from "@/design-system";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { computeBurntToday, computeNetKcal, elapsedDayFraction } from "../calories";
import { useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
const TalkToEllenSheet = lazy(() =>
  import("./TalkToEllenSheet").then((m) => ({ default: m.TalkToEllenSheet })),
);
import { useRoutine, ROUTINES_QUERY_KEY } from "@/features/support/hooks/useRoutines";
import type { AgentChannel } from "@/server/features/agent/types";
import { useWellbeingToday } from "../hooks/useWellbeingToday";
import { useTodayMoodTags } from "../hooks/useTodayMoodTags";
import { useNextSmartNotification } from "@/features/notifications/hooks/useNextSmartNotification";
import { NextNotificationChip } from "@/features/notifications/components/NextNotificationChip";

const ELLEN_AGENT_KEY = "wellbeing_agent";
const ELLEN_ROUTINE_KEY = "wellbeing_daily_checkin";

const CHANNEL_LABEL: Record<AgentChannel, string> = {
  in_app: "In-app",
  sms: "SMS",
  whatsapp: "WhatsApp",
  voice: "Voice call",
};

function formatTime(t: string | null | undefined): string {
  if (!t) return ",";
  const [hStr, mStr] = t.slice(0, 5).split(":");
  const hour = parseInt(hStr, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${mStr} ${ampm}`;
}

function GradientDashCard({
  children,
  onClick,
  as: Component = "div",
  ...rest
}: {
  children: React.ReactNode;
  onClick?: () => void;
  as?: React.ElementType;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Component
      className={cn(
        "rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(28,90%,55%)]",
        onClick && "cursor-pointer",
      )}
      onClick={onClick}
      {...rest}
    >
      <div className="relative overflow-hidden rounded-2xl p-4 bg-background/10 backdrop-blur-xl">
        <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-[hsl(220,80%,35%)]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-[hsl(28,90%,55%)]/15 blur-2xl" />
        <div className="relative z-10">{children}</div>
      </div>
    </Component>
  );
}

export function WellbeingHomeCard() {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const { data, loading } = useWellbeingToday();
  const { tally: moodTally } = useTodayMoodTags();
  const [, setTick] = useState(0);
  const rafRef = useRef<number | null>(null);
  const [ellenSheetOpen, setEllenSheetOpen] = useState(false);
  const { routine: ellenRoutine } = useRoutine(ELLEN_AGENT_KEY, ELLEN_ROUTINE_KEY);
  const queryClient = useQueryClient();
  const nextNotif = useNextSmartNotification("wellbeing_agent");

  // Re-tick ~once a second via rAF so the live "burnt" number progresses
  // continuously. Pure compute, no I/O — cheap to run.
  useEffect(() => {
    let last = performance.now();
    const loop = (now: number) => {
      if (now - last >= 1000) {
        last = now;
        setTick((t) => (t + 1) % 1_000_000);
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
    return () => {
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (enabledAgents === null) return null;
  if (!isAgentEnabled("wellbeing_agent")) return null;

  if (loading) {
    return (
      <GradientDashCard>
        <div className="flex items-center gap-3 text-[11px] text-white/70">
          <Loader2 className="h-4 w-4 animate-spin text-white/80" />
          Loading wellbeing…
        </div>
      </GradientDashCard>
    );
  }

  if (!data) {
    return (
      <GradientDashCard>
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
            <HeartPulse className="h-4 w-4" />
          </span>
          <p className="text-sm font-semibold text-white">Wellbeing unavailable</p>
        </div>
      </GradientDashCard>
    );
  }

  const { profile, today, rings, wellnessScore, profile_complete } = data;
  const burnt = computeBurntToday({
    bmrKcal: profile.bmrKcal,
    tdeeKcal: profile.calorieTargetKcal,
    activityKcalToday: today.activityLoggedKcal,
    timezone: data.timezone,
  });
  const net = computeNetKcal(today.foodLoggedKcal, burnt.burntKcal);

  // Sub-kcal display: at ~1 kcal/min the trailing decimal changes every ~6s
  // so the number visibly moves between integer ticks. Uses the same local
  // day fraction as computeBurntToday so it matches the rounded value.
  const burntDisplay = (
    (profile.bmrKcal ?? 0) * elapsedDayFraction(data.timezone) +
    Math.max(0, today.activityLoggedKcal ?? 0)
  ).toFixed(1);

  return (
    <>
      <GradientDashCard>
        <div className="flex items-start justify-between gap-3">
          <Link
            to="/agents/$slug"
            params={{ slug: "wellbeing" }}
            className="flex min-w-0 flex-1 items-start gap-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <HeartPulse className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">Wellbeing</p>
              {profile_complete ? (
                <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                  {today.waterLoggedGlasses}/{profile.waterTargetGlasses} glasses ·{" "}
                  {today.foodLoggedKcal}/{profile.calorieTargetKcal ?? ","} kcal
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                  Add your body metrics to unlock daily targets
                </p>
              )}
            </div>
          </Link>
          <div className="flex flex-shrink-0 items-center gap-1.5 text-white/85">
            <span className="rounded-full border border-white/10 bg-white/10 px-2 py-1 text-[10px] font-semibold backdrop-blur-sm tabular-nums">
              {wellnessScore}/100
            </span>
            <Link to="/agents/$slug" params={{ slug: "wellbeing" }}>
              <ChevronRight className="h-4 w-4 text-white/60" />
            </Link>
          </div>
        </div>

        {profile.bmrKcal ? (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-white/80 backdrop-blur-sm">
            <Flame className="h-4 w-4 shrink-0 text-[hsl(28,90%,65%)] animate-flame-breathe" />
            <div className="flex flex-1 items-center justify-between gap-3 tabular-nums">
              <span>
                <span className="font-semibold text-white">{burntDisplay}</span>
                <span className="text-white/55"> / {burnt.projectedDayKcal} kcal burnt</span>
              </span>
              <span>
                <span className="text-white/55">Net </span>
                <span
                  className={cn(
                    "font-semibold",
                    net >= 0 ? "text-white" : "text-[hsl(140,60%,75%)]",
                  )}
                >
                  {net > 0 ? `+${net}` : net < 0 ? `−${Math.abs(net)}` : net}
                </span>
              </span>
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex items-start justify-around gap-2">
          {rings.map((r) => (
            <div key={r.key} className="flex flex-col items-center gap-1">
              <ProgressRing value={r.value ?? 0} size={42} strokeWidth={4} variant="onDark" />
              <p className="text-[10px] font-medium text-white/75">{r.label}</p>
            </div>
          ))}
          {(() => {
            const good = moodTally.good;
            const okay = moodTally.okay;
            const bad = moodTally.bad;
            const total = good + okay + bad;
            // Dominant tone drives the centered face icon (ties: good > okay > bad)
            const dominant: "good" | "okay" | "bad" | null =
              total === 0
                ? null
                : good >= okay && good >= bad
                  ? "good"
                  : okay >= bad
                    ? "okay"
                    : "bad";
            const ICONS = { good: Smile, okay: Meh, bad: Frown } as const;
            const COLORS = {
              good: "hsl(140,60%,55%)",
              okay: "hsl(35,90%,55%)",
              bad: "hsl(0,75%,60%)",
            } as const;
            const DomIcon = dominant ? ICONS[dominant] : null;

            // Ring geometry — match siblings (size 42, strokeWidth 4)
            const size = 42;
            const stroke = 4;
            const r = (size - stroke) / 2;
            const circ = 2 * Math.PI * r;
            const segs = (["good", "okay", "bad"] as const)
              .map((k) => ({ k, count: k === "good" ? good : k === "okay" ? okay : bad }))
              .filter((s) => s.count > 0);
            let acc = 0;

            return (
              <div className="flex flex-col items-center gap-1">
                <div className="relative" style={{ width: size, height: size }}>
                  <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="-rotate-90"
                    role="img"
                    aria-label={
                      total === 0
                        ? "Mood: not logged"
                        : `Mood today: ${good} good, ${okay} okay, ${bad} bad`
                    }
                  >
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={r}
                      fill="none"
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth={stroke}
                    />
                    {segs.map((s) => {
                      const len = (s.count / total) * circ;
                      const offset = -acc;
                      acc += len;
                      return (
                        <circle
                          key={s.k}
                          cx={size / 2}
                          cy={size / 2}
                          r={r}
                          fill="none"
                          stroke={COLORS[s.k]}
                          strokeWidth={stroke}
                          strokeLinecap="butt"
                          strokeDasharray={`${len} ${circ - len}`}
                          strokeDashoffset={offset}
                          style={{ transition: "stroke-dasharray 400ms ease" }}
                        />
                      );
                    })}
                  </svg>
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    {DomIcon ? (
                      <DomIcon className="h-4 w-4 text-white/85" aria-hidden />
                    ) : (
                      <span className="text-[10px] text-white/40">,</span>
                    )}
                  </span>
                </div>
                <p className="text-[10px] font-medium text-white/75">Mood</p>
              </div>
            );
          })()}
        </div>

        {/* Talk to ellen strip */}
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
            <Mic className="h-3.5 w-3.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-white">Talk to ellen</p>
            <p className="truncate text-[10px] text-white/60">
              {ellenRoutine && ellenRoutine.status === "active"
                ? `Daily check-in · ${formatTime(ellenRoutine.scheduled_time)} · ${CHANNEL_LABEL[ellenRoutine.channel as AgentChannel]}`
                : "Schedule a daily check-in"}
            </p>
          </div>
          <Link
            to="/agents/$slug"
            params={{ slug: "wellbeing" }}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/25"
          >
            <Mic className="h-3 w-3" aria-hidden />
            Talk now
          </Link>
          <button
            type="button"
            aria-label="Edit ellen check-in"
            disabled
            aria-disabled
            title="Coming soon, SMS, WhatsApp and voice not yet connected"
            onClick={(e) => e.stopPropagation()}
            className="rounded-full border border-white/10 bg-white/5 p-1 text-white/85 opacity-40 grayscale cursor-not-allowed"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {nextNotif?.nextAt ? (
          <div className="mt-2">
            <NextNotificationChip nextAt={nextNotif.nextAt} />
          </div>
        ) : null}
      </GradientDashCard>

      {ellenSheetOpen ? (
        <Suspense fallback={null}>
          <TalkToEllenSheet
            open={ellenSheetOpen}
            onOpenChange={setEllenSheetOpen}
            routine={ellenRoutine}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ROUTINES_QUERY_KEY })}
          />
        </Suspense>
      ) : null}
    </>
  );
}
