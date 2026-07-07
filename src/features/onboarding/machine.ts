import { useCallback, useMemo, useState } from "react";
import type { OnboardingMode, OnboardingPhase, OnboardingQuestion } from "./types";

function defaultAnswers(): Record<string, unknown> {
  try {
    return { onb_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  } catch {
    return { onb_timezone: "UTC" };
  }
}

export function useOnboardingMachine(questions: OnboardingQuestion[]) {
  const [phase, setPhase] = useState<OnboardingPhase>("mode_select");
  const [mode, setMode] = useState<OnboardingMode | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>(defaultAnswers());
  const [stepIndex, setStepIndex] = useState(0);

  const visibleSteps = useMemo(
    () => questions.filter((q) => !q.condition || q.condition(answers)),
    [questions, answers],
  );
  const currentStep = visibleSteps[stepIndex] ?? null;
  const totalSteps = visibleSteps.length;
  const progress = totalSteps > 0 ? ((stepIndex + 1) / totalSteps) * 100 : 0;

  const setAnswer = useCallback((field: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [field]: value }));
  }, []);

  const selectMode = useCallback((selectedMode: OnboardingMode) => {
    setMode(selectedMode);
    setPhase(selectedMode === "voice" ? "voice" : "questions");
    setStepIndex(0);
  }, []);

  const next = useCallback(() => {
    setStepIndex((index) => {
      const nextIndex = index + 1;
      if (nextIndex >= visibleSteps.length) {
        setPhase("summary");
        return index;
      }
      return nextIndex;
    });
  }, [visibleSteps.length]);

  const back = useCallback(() => {
    if (stepIndex === 0) setPhase("mode_select");
    else setStepIndex((index) => Math.max(0, index - 1));
  }, [stepIndex]);

  const editFromSummary = useCallback(() => {
    setPhase("questions");
    setStepIndex(0);
  }, []);

  const goToSummary = useCallback(() => setPhase("summary"), []);
  const continueWithQuestions = useCallback(() => setPhase("questions"), []);
  const restart = useCallback(() => {
    setPhase("mode_select");
    setMode(null);
    setStepIndex(0);
    setAnswers(defaultAnswers());
  }, []);
  const startSaving = useCallback(() => setPhase("saving"), []);

  return {
    phase,
    mode,
    answers,
    currentStep,
    stepIndex,
    totalSteps,
    progress,
    visibleSteps,
    selectMode,
    setAnswer,
    next,
    back,
    editFromSummary,
    goToSummary,
    continueWithQuestions,
    restart,
    startSaving,
  };
}
