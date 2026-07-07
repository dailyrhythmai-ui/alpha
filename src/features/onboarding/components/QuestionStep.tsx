import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./ProgressBar";
import { onbChipBase, onbIdle } from "../theme";
import type { OnboardingQuestion, JsonValue } from "../types";
import { QuestionField, type QuestionKind } from "@/features/questions";
import { ProChip } from "@/features/home/components/PromoCard";

/**
 * Channels not yet shipped — rendered disabled in the onboarding wizard with
 * a "Pro" pill so users can see them coming. Keep this list narrow.
 */
const PRO_LOCKED_OPTION_VALUES = new Set(["whatsapp"]);

function buildProOptionMeta(options?: { value: string; label: string }[]) {
  if (!options?.length) return undefined;
  const meta: Record<string, { disabled?: boolean; badge?: React.ReactNode }> = {};
  let any = false;
  for (const opt of options) {
    if (PRO_LOCKED_OPTION_VALUES.has(opt.value)) {
      meta[opt.value] = { disabled: true, badge: <ProChip /> };
      any = true;
    }
  }
  return any ? meta : undefined;
}

/**
 * Map onboarding's `InputType` to the canonical `QuestionKind` used by the
 * shared `QuestionField`. Single source of truth so every surface (Onboarding,
 * Home, Progress) renders identical inputs.
 */
function inputTypeToKind(t: OnboardingQuestion["inputType"]): QuestionKind {
  switch (t) {
    case "toggle":
      return "toggle";
    case "select":
      return "single";
    case "multi-select":
      return "multi";
    case "time":
      return "time";
    case "date":
      return "date";
    case "number":
      return "number";
    case "long_text":
      return "long_text";
    case "text":
    default:
      return "short_text";
  }
}

export function QuestionStep({
  step,
  progress,
  answers,
  onAnswer,
  onNext,
  onBack,
}: {
  step: OnboardingQuestion;
  stepIndex: number;
  totalSteps: number;
  progress: number;
  answers: Record<string, unknown>;
  onAnswer: (field: string, value: unknown) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const currentValue = answers[step.field] as JsonValue;
  const kind = inputTypeToKind(step.inputType);
  const optionMeta = useMemo(() => buildProOptionMeta(step.options), [step.options]);

  // Auto-advance only for true tap-to-pick kinds (toggle / single).
  // Time and date use a scroll wheel — auto-advancing on commit is
  // unintuitive, so they get an explicit Continue button instead.
  const autoAdvance = kind === "toggle" || kind === "single";
  const [pendingAdvance, setPendingAdvance] = useState(false);
  useEffect(() => {
    if (!pendingAdvance) return;
    const id = setTimeout(() => {
      setPendingAdvance(false);
      onNext();
    }, 180);
    return () => clearTimeout(id);
  }, [pendingAdvance, onNext]);

  const isFilled = (() => {
    if (kind === "multi") return Array.isArray(currentValue) && currentValue.length > 0;
    if (kind === "toggle") return currentValue === true || currentValue === false;
    if (currentValue == null) return false;
    if (typeof currentValue === "string") return currentValue.trim().length > 0;
    return true;
  })();

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <div className="sticky top-0 z-10 border-b border-border/30 bg-background/80 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className={cn(onbChipBase, onbIdle, "h-8 w-8 shrink-0 px-0")}>
            <ArrowLeft className="h-4 w-4" />
          </button>
          <ProgressBar progress={progress} />
          <span className="text-[10px] tabular-nums text-muted-foreground/50">
            {Math.round(progress)}%
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center px-4 py-6">
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto w-full max-w-md space-y-4 p-4"
        >
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/50">
            {step.section}
          </h3>
          <label className="block text-xs font-medium text-foreground/70">{step.question}</label>

          <QuestionField
            kind={kind}
            value={currentValue}
            options={step.options}
            optionMeta={optionMeta}
            subtitle={step.subtitle}
            layout="stacked"
            onChange={(v) => onAnswer(step.field, v)}
            onCommit={(v) => {
              onAnswer(step.field, v);
              if (autoAdvance) setPendingAdvance(true);
            }}
          />

          {/* Continue button for kinds that don't auto-advance */}
          {!autoAdvance ? (
            <button
              type="button"
              disabled={!isFilled}
              onClick={onNext}
              className={cn(
                onbChipBase,
                onbIdle,
                "w-full disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] touch-manipulation",
              )}
            >
              Continue
            </button>
          ) : null}
        </motion.div>
      </div>
    </div>
  );
}
