/**
 * WakeUpHomeCard — Home card for Dawn (wake_up_agent).
 * Same Talk-to pattern as MeditationHomeCard, defaulted to morning.
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Sunrise, Settings2, Mic } from "lucide-react";
import { GradientShell } from "@/features/home/components/PromoCard";
import { NotificationsOffBadge } from "@/components/agents/NotificationsOffBadge";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useRoutine, ROUTINES_QUERY_KEY } from "@/features/support/hooks/useRoutines";
import type { AgentChannel } from "@/server/features/agent/types";
import { lazy, Suspense } from "react";
const TalkToDawnSheet = lazy(() =>
  import("./TalkToDawnSheet").then((m) => ({ default: m.TalkToDawnSheet })),
);
const AGENT_KEY = "wake_up_agent";
const ROUTINE_KEY = "wake_up_alarm";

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

export function WakeUpHomeCard() {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { routine } = useRoutine(AGENT_KEY, ROUTINE_KEY);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(AGENT_KEY)) return null;

  return (
    <>
      <GradientShell
        accent="gold"
        onClick={() => navigate({ to: "/agents/$slug", params: { slug: "dawn" } })}
        className="flex-1 p-3"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <Sunrise className="h-3.5 w-3.5" />
            </span>
            <div className="flex items-center gap-1.5">
              {routine && routine.status !== "active" && <NotificationsOffBadge />}
              <button
                type="button"
                aria-label="Talk to dawn"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate({ to: "/agents/$slug", params: { slug: "dawn" } });
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/85 transition-colors hover:bg-white/20"
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Edit Dawn alarm"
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
            Wake up with dawn
          </p>
          <p className="mt-0.5 text-[10px] leading-snug text-white/70">
            {routine && routine.status === "active"
              ? `${formatTime(routine.scheduled_time)} · ${CHANNEL_LABEL[routine.channel as AgentChannel]}`
              : "Your morning alarm"}
          </p>
        </div>
      </GradientShell>

      {sheetOpen ? (
        <Suspense fallback={null}>
          <TalkToDawnSheet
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
