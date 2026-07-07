/**
 * HabitHomeCard — Home tile for the Habit agent. Mirrors WakeUpHomeCard.
 * Card tap → /agents/habit (talk). Cog → schedule sheet.
 * Subtitle reads the user's locked habit (stored under support_agent +
 * routine_key="habit_tracker") so the user sees their habit at a glance.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Target, Settings2, Trash2, Mic, Plus } from "lucide-react";
import { GradientShell } from "@/features/home/components/PromoCard";
import { NotificationsOffBadge } from "@/components/agents/NotificationsOffBadge";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useRoutines, ROUTINES_QUERY_KEY } from "@/features/support/hooks/useRoutines";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getHabit } from "@/server/features/habit.functions";
import type { AgentChannel } from "@/server/features/agent/types";
import { lazy, Suspense } from "react";
const TalkToHabitSheet = lazy(() =>
  import("./TalkToHabitSheet").then((m) => ({ default: m.TalkToHabitSheet })),
);
import { HabitSetupSheet } from "./HabitSetupSheet";
import { HabitDeleteSheet } from "./HabitDeleteSheet";
import { useNextSmartNotification } from "@/features/notifications/hooks/useNextSmartNotification";
import { NextNotificationChip } from "@/features/notifications/components/NextNotificationChip";
const AGENT_KEY = "habit_agent";
const REMINDER_ROUTINE_KEY = "habit_reminder";
const HABIT_QUERY_KEY = ["habit", "current"] as const;

const MOTIVATIONAL_QUOTES = [
  "Build routines. Be Better.",
  "Stay disciplined. Be Better.",
  "Choose progress. Be Better.",
  "Make it daily. Be Better.",
  "Stick with it. Be Better.",
  "Create momentum. Be Better.",
  "Stay committed. Be Better.",
  "Keep improving. Be Better.",
  "Keep your word. Be Better.",
  "Train your mind. Be Better.",
  "Protect your routine. Be Better.",
  "Repeat what works. Be Better.",
  "Choose better habits. Be Better.",
  "Keep the rhythm. Be Better.",
  "Follow through. Be Better.",
  "Stay the course. Be Better.",
  "Keep it simple. Be Better.",
  "Do it daily. Be Better.",
  "Stay on track. Be Better.",
  "Stay consistent. Be Better.",
];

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

export function HabitHomeCard() {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { routines } = useRoutines();
  const reminder =
    routines.find((x) => x.agent_key === AGENT_KEY && x.routine_key === REMINDER_ROUTINE_KEY) ??
    null;
  const { data: habit } = useQuery({
    queryKey: HABIT_QUERY_KEY,
    queryFn: () => callAuthedServerFn(getHabit),
  });
  const nextNotif = useNextSmartNotification("habit_agent");

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: HABIT_QUERY_KEY });
    window.addEventListener("habit:updated", handler);
    return () => window.removeEventListener("habit:updated", handler);
  }, [queryClient]);

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(AGENT_KEY)) return null;

  const habitText = habit?.text ?? null;
  const hasHabit = !!habitText;
  const subtitle = hasHabit
    ? reminder && reminder.status === "active"
      ? `${formatTime(reminder.scheduled_time)} · ${CHANNEL_LABEL[reminder.channel as AgentChannel]}`
      : (habitText ?? "")
    : "Lock one habit · 30-day commitment";

  const currentQuote = (() => {
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    const idx = Math.floor(Date.now() / TWELVE_HOURS_MS);
    return MOTIVATIONAL_QUOTES[idx % MOTIVATIONAL_QUOTES.length];
  })();

  return (
    <>
      <GradientShell
        accent="peach"
        onClick={
          hasHabit
            ? () => navigate({ to: "/agents/$slug", params: { slug: "hugo" } })
            : () => setSetupOpen(true)
        }
        className="flex-1 p-3"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <Target className="h-3.5 w-3.5" />
            </span>
            <div className="flex items-center gap-1.5">
              {hasHabit && reminder && reminder.status !== "active" && <NotificationsOffBadge />}
              <button
                type="button"
                aria-label={hasHabit ? "Delete habit" : "Set up habit"}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasHabit) setDeleteOpen(true);
                  else setSetupOpen(true);
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/85 transition-colors hover:bg-white/20"
              >
                {hasHabit ? (
                  <Trash2 className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Talk to Hugo"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate({ to: "/agents/$slug", params: { slug: "hugo" } });
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/85 transition-colors hover:bg-white/20"
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Edit habit check-in"
                disabled
                aria-disabled
                title="Coming soon, SMS, WhatsApp and voice not yet connected"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/85 opacity-40 grayscale cursor-not-allowed"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-2 text-[12px] font-semibold leading-tight text-white">
            {hasHabit ? "Talk to hugo" : "Set up your habit"}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-white/70">{subtitle}</p>
          {hasHabit && habitText ? (
            <div className="relative mt-2 overflow-hidden">
              <p className="inline-block animate-marquee whitespace-nowrap">
                <span className="text-[10px] font-medium text-white">"{habitText}".</span>{" "}
                <span className="text-[10px] text-white/50">· {currentQuote} ·</span>
              </p>
            </div>
          ) : null}
          {hasHabit && nextNotif?.nextAt ? (
            <div className="mt-2">
              <NextNotificationChip nextAt={nextNotif.nextAt} label="Next nudge in" />
            </div>
          ) : null}
        </div>
      </GradientShell>

      {sheetOpen ? (
        <Suspense fallback={null}>
          <TalkToHabitSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            routine={reminder}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ROUTINES_QUERY_KEY })}
          />
        </Suspense>
      ) : null}

      <HabitSetupSheet open={setupOpen} onOpenChange={setSetupOpen} />

      <HabitDeleteSheet
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        hasHabit={hasHabit}
        onDeleted={() => {
          queryClient.setQueryData(HABIT_QUERY_KEY, {
            text: null,
            locked_at: null,
            enabled: false,
          });
          queryClient.invalidateQueries({ queryKey: HABIT_QUERY_KEY });
        }}
      />
    </>
  );
}
