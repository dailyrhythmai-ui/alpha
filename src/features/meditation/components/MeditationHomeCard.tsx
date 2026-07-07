/**
 * MeditationHomeCard — Home card for medi (meditation_agent).
 * Mirrors the Talk-to strip from WellbeingHomeCard but is summary-only:
 * tap "Talk now" to open the agent orb, settings cog to schedule.
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Brain, Mic, Settings2 } from "lucide-react";
import { GradientShell } from "@/features/home/components/PromoCard";
import { NotificationsOffBadge } from "@/components/agents/NotificationsOffBadge";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useRoutine, ROUTINES_QUERY_KEY } from "@/features/support/hooks/useRoutines";
import { useMeditationToday } from "../hooks/useMeditationToday";
import type { AgentChannel } from "@/server/features/agent/types";
import { lazy, Suspense } from "react";
const TalkToMediSheet = lazy(() =>
  import("./TalkToMediSheet").then((m) => ({ default: m.TalkToMediSheet })),
);
const AGENT_KEY = "meditation_agent";
const ROUTINE_KEY = "meditation_evening_checkin";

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

export function MeditationHomeCard() {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { routine } = useRoutine(AGENT_KEY, ROUTINE_KEY);
  const queryClient = useQueryClient();
  const { data: today } = useMeditationToday();

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(AGENT_KEY)) return null;

  return (
    <>
      <GradientShell accent="indigo" className="p-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
            <Brain className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-white">Meditation with medi</p>
              {routine && routine.status !== "active" && <NotificationsOffBadge />}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-white/70">
              {routine && routine.status === "active"
                ? `Check-in · ${formatTime(routine.scheduled_time)} · ${CHANNEL_LABEL[routine.channel as AgentChannel]}`
                : "Guided meditation, breathwork & wind-down"}
            </p>
          </div>
        </div>

        {today.sessions > 0 ? (
          <p className="mt-2 text-[11px] font-medium text-white/80">
            Today · {today.minutes}m · {today.sessions} session{today.sessions === 1 ? "" : "s"}
            {today.lastTechnique ? ` · ${today.lastTechnique.split(",").map((s) => s.trim().replace(/_/g, " ")).join(", ")}` : ""}
          </p>
        ) : null}

        <div className="mt-3 flex items-center gap-2">
          <Link
            to="/agents/$slug"
            params={{ slug: "medi" }}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/15 px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-white/25"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden />
            <span className="truncate">Talk to medi</span>
          </Link>
          <button
            type="button"
            aria-label="Edit medi check-in"
            disabled
            aria-disabled
            title="Coming soon, SMS, WhatsApp and voice not yet connected"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/85 opacity-40 grayscale cursor-not-allowed"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
      </GradientShell>

      {sheetOpen ? (
        <Suspense fallback={null}>
          <TalkToMediSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            routine={routine}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ROUTINES_QUERY_KEY })}
          />
        </Suspense>
      ) : null}
    </>
  );
}
