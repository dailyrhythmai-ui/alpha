import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import {
  ModeSelector,
  OnboardingSummary,
  QuestionStep,
  VoiceOnboarding,
  toRuntimeQuestions,
  useOnboardingMachine,
} from "@/features/onboarding";
import {
  getOnboardingPlan,
  submitOnboardingResponses,
  getOnboardingStatus,
} from "@/server/features/onboarding.functions";
import { useAuthReady } from "@/hooks/useAuthReady";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export const Route = createFileRoute("/onboarding")({ component: OnboardingPage });

// Hidden from the onboarding wizard. Still editable on Home + Profile and
// still write to user_preferences when the user sets them there.
// Add a key here to defer it out of first-run without changing the DB.
const HIDDEN_FROM_ONBOARDING = new Set<string>([
  "onb_work_start_time", // → Home Transport (Work tile)
  "onb_transport_mode", // → Home Transport (Travel tile)
]);

function OnboardingPage() {
  const navigate = useNavigate();
  const { ready, user } = useAuthReady();
  const [statusChecked, setStatusChecked] = useState(false);
  const [planQuestions, setPlanQuestions] = useState<
    Awaited<ReturnType<typeof getOnboardingPlan>>["questions"] | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    if (!statusChecked) {
      let cancelled = false;
      callAuthedServerFn(getOnboardingStatus)
        .then((status) => {
          if (cancelled) return;
          if (status?.completed) {
            navigate({ to: "/agents/aria" });
            return;
          }
          setStatusChecked(true);
        })
        .catch(() => {
          // If the status probe fails, let the wizard render rather than
          // trapping the user — the submit step is idempotent.
          if (!cancelled) setStatusChecked(true);
        });
      return () => {
        cancelled = true;
      };
    }
    if (!planQuestions) {
      callAuthedServerFn(getOnboardingPlan)
        .then(async (plan) => {
          if (!plan) return;
          const visibleQuestions = plan.questions.filter(
            (q) => !HIDDEN_FROM_ONBOARDING.has(q.key),
          );
          // Empty plan = this org hasn't configured onboarding questions yet.
          // Auto-complete with no responses so user_profiles.onboarding_completed
          // gets flipped, then bounce to /home. Org admins can add questions
          // later; existing users won't be blocked.
          if (!visibleQuestions.length) {
            try {
              await callAuthedServerFn(submitOnboardingResponses, {
                data: { source: "manual", responses: [] },
              });
            } catch {
              /* non-fatal — still send them to /home */
            }
            navigate({ to: "/agents/aria" });
            return;
          }
          setPlanQuestions(visibleQuestions);
        })
        .catch(() => setError("We couldn't load onboarding. Please refresh."));
    }
  }, [ready, user, statusChecked, planQuestions, navigate]);

  const questions = useMemo(() => toRuntimeQuestions(planQuestions ?? []), [planQuestions]);
  const machine = useOnboardingMachine(questions);
  const knownFields = useMemo(() => new Set(questions.map((q) => q.field)), [questions]);
  const requiredFields = useMemo(
    () => questions.filter((q) => q.isRequired).map((q) => q.field),
    [questions],
  );
  const expectedKeys = useMemo(() => questions.map((q) => q.field), [questions]);

  async function confirm() {
    setError(null);
    const missing = requiredFields.filter((f) => {
      const v = machine.answers[f];
      return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    });
    if (missing.length > 0) {
      setMissingFields(missing);
      setError("Please fill in all required fields before continuing.");
      return;
    }
    setMissingFields([]);
    setSaving(true);
    try {
      const responses = Object.entries(machine.answers)
        .filter(([k]) => knownFields.has(k))
        .map(([question_key, value]) => ({ question_key, value }));
      await callAuthedServerFn(submitOnboardingResponses, {
        data: { source: machine.mode ?? "manual", responses },
      });
      navigate({ to: "/agents/aria" });
    } catch {
      setError("We couldn't save your rhythm. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!ready || !user || !statusChecked || !planQuestions)
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  return (
    <AppShell>
      <AnimatePresence mode="wait">
        {machine.phase === "mode_select" && (
          <ModeSelector key="mode" onSelect={machine.selectMode} />
        )}
        {machine.phase === "voice" && (
          <VoiceOnboarding
            key="voice"
            questions={questions}
            expectedKeys={expectedKeys}
            requiredKeys={requiredFields}
            onRestart={machine.restart}
            onAnswer={machine.setAnswer}
            onComplete={machine.goToSummary}
          />
        )}
        {machine.phase === "questions" && machine.currentStep && (
          <QuestionStep
            key={machine.currentStep.id}
            step={machine.currentStep}
            stepIndex={machine.stepIndex}
            totalSteps={machine.totalSteps}
            progress={machine.progress}
            answers={machine.answers}
            onAnswer={machine.setAnswer}
            onNext={machine.next}
            onBack={machine.back}
          />
        )}
        {(machine.phase === "summary" || machine.phase === "saving") && (
          <OnboardingSummary
            key="summary"
            answers={machine.answers}
            questions={questions}
            onEdit={machine.setAnswer}
            onConfirm={confirm}
            onRestart={machine.restart}
            saving={saving}
            error={error}
            missingFields={missingFields}
          />
        )}
      </AnimatePresence>
    </AppShell>
  );
}
