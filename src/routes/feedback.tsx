import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { FeedbackTalkMode, FeedbackTypeMode } from "@/features/feedback";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useActiveAgent } from "@/contexts/ActiveAgentContext";

export const Route = createFileRoute("/feedback")({
  head: () => ({
    meta: [
      { title: "Feedback, Daily Rhythm" },
      {
        name: "description",
        content: "Share your feedback to help us improve your daily rhythm experience.",
      },
    ],
  }),
  component: FeedbackPage,
});

function FeedbackPage() {
  const [activeMode, setActiveMode] = useState<"talk" | "type">("talk");
  const { isAgentEnabled, enabledAgents } = useEnabledAgents();
  const { activeAgentId, endAgent } = useActiveAgent();

  const annaEnabled = isAgentEnabled("feedback_agent");
  const stillLoading = enabledAgents === null;
  // Feedback page visibility = feedback_agent (Anna) status. Same single
  // switch as every other agent.
  const featureOff = !stillLoading && !annaEnabled;

  const switchMode = (next: "talk" | "type") => {
    if (activeAgentId === "feedback_agent") {
      void endAgent();
    }
    setActiveMode(next);
  };

  return (
    <AppShell>
      <div className="bg-app-gradient h-[calc(100dvh-var(--app-shell-nav-offset))] overflow-hidden flex flex-col">
        <Link
          to="/settings"
          className="absolute top-4 left-4 z-10 inline-flex items-center gap-1 text-sm text-muted-foreground active:opacity-60"
        >
          <ChevronLeft className="h-4 w-4" />
          Settings
        </Link>

        {featureOff ? (
          <div className="max-w-lg mx-auto w-full px-4 pt-20">
            <div className="glass-card p-5 text-center">
              <h1 className="text-lg font-semibold text-foreground">Feedback isn't available</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                This feature is currently disabled.
              </p>
            </div>
          </div>
        ) : !annaEnabled && activeMode === "talk" && !stillLoading ? (
          <FeedbackTypeMode onSwitchMode={() => switchMode("type")} />
        ) : activeMode === "talk" ? (
          <FeedbackTalkMode onSwitchMode={() => switchMode("type")} />
        ) : (
          <FeedbackTypeMode onSwitchMode={() => annaEnabled && switchMode("talk")} />
        )}
      </div>
    </AppShell>
  );
}
