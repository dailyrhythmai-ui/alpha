import { useMemo } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AppToggle } from "@/design-system";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { PhoneInput } from "@/components/inputs/PhoneInput";
import { cn } from "@/lib/utils";
import { GradientOrb } from "@/components/GradientOrb";
import { SummarySection } from "./SummarySection";
import { onbCtaGradient, onbIdle, onbSelected } from "../theme";
import type { OnboardingOption, OnboardingQuestion } from "../types";
import { ProChip } from "@/features/home/components/PromoCard";

const PRO_LOCKED_OPTION_VALUES = new Set(["whatsapp"]);

function buildSections(answers: Record<string, unknown>, questions: OnboardingQuestion[]) {
  const sections: { name: string; fields: OnboardingQuestion[] }[] = [];
  const map = new Map<string, OnboardingQuestion[]>();
  for (const q of questions) {
    const v = answers[q.field];
    const hasValue =
      v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
    // Show if visibility passes OR the user/voice already provided a value.
    if (q.condition && !q.condition(answers) && !hasValue) continue;
    if (!map.has(q.section)) {
      map.set(q.section, []);
      sections.push({ name: q.section, fields: map.get(q.section)! });
    }
    map.get(q.section)!.push(q);
  }
  return sections;
}
const chipBase =
  "rounded-full px-3 py-1.5 text-xs font-medium transition-all touch-manipulation active:scale-[0.96]";
function ButtonGroup({
  value,
  options,
  onChange,
}: {
  value: string;
  options: OnboardingOption[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const locked = PRO_LOCKED_OPTION_VALUES.has(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            disabled={locked}
            aria-disabled={locked || undefined}
            onClick={() => {
              if (locked) return;
              onChange(opt.value);
            }}
            className={cn(
              chipBase,
              "inline-flex items-center gap-1.5",
              value === opt.value ? onbSelected : onbIdle,
              locked && "pointer-events-none opacity-50",
            )}
          >
            {opt.label}
            {locked ? <ProChip /> : null}
          </button>
        );
      })}
    </div>
  );
}
function MultiChips({
  value,
  options,
  onChange,
}: {
  value: string[];
  options: OnboardingOption[];
  onChange: (v: string[]) => void;
}) {
  const selected = Array.isArray(value) ? value : [];
  const toggle = (v: string) =>
    onChange(selected.includes(v) ? selected.filter((s) => s !== v) : [...selected, v]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const locked = PRO_LOCKED_OPTION_VALUES.has(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            disabled={locked}
            aria-disabled={locked || undefined}
            onClick={() => {
              if (locked) return;
              toggle(opt.value);
            }}
            className={cn(
              chipBase,
              "inline-flex items-center gap-1.5",
              selected.includes(opt.value) ? onbSelected : onbIdle,
              locked && "pointer-events-none opacity-50",
            )}
          >
            {opt.label}
            {locked ? <ProChip /> : null}
          </button>
        );
      })}
    </div>
  );
}
export function OnboardingSummary({
  answers,
  questions,
  onEdit,
  onConfirm,
  onRestart,
  saving,
  error,
  missingFields = [],
}: {
  answers: Record<string, unknown>;
  questions: OnboardingQuestion[];
  onEdit: (field: string, value: unknown) => void;
  onConfirm: () => void;
  onRestart: () => void;
  saving: boolean;
  error?: string | null;
  missingFields?: string[];
}) {
  const sections = useMemo(() => buildSections(answers, questions), [answers, questions]);
  const firstName =
    typeof answers.onb_first_name === "string" ? answers.onb_first_name.split(" ")[0] : "";
  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex min-h-[100dvh] flex-col bg-background"
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="flex flex-col items-center px-6 pb-8 pt-14">
        <GradientOrb className="mb-5 h-16 w-16" />
        <h1 className="text-center text-lg font-semibold text-foreground">
          {firstName ? `Looking good, ${firstName}` : "Review your daily rhythm"}
        </h1>
        <p className="mt-2 max-w-[280px] text-center text-xs text-muted-foreground">
          Tap any section to review or edit before you start.
        </p>
        <button
          onClick={onRestart}
          className="mt-4 flex items-center gap-1.5 text-xs text-[hsl(200,80%,55%)]/70 transition-colors hover:text-[hsl(200,80%,55%)]"
        >
          <RotateCcw className="h-3 w-3" />
          Start over
        </button>
      </div>
      <div className="flex-1 space-y-3 px-5 pb-40">
        {sections.map((section, index) => (
          <motion.div
            key={section.name}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
          >
            <SummarySection
              name={section.name}
              fields={section.fields}
              answers={answers}
              defaultOpen={index === 0}
            >
              {section.fields.map((field) => {
                const value = answers[field.field];
                const hasError = missingFields.includes(field.field);
                return (
                  <div
                    key={field.id}
                    className={cn(
                      "space-y-2",
                      hasError && "rounded-xl p-2 ring-1 ring-destructive/50",
                    )}
                  >
                    <label className="flex items-center gap-1.5 text-xs font-medium text-foreground/70">
                      {field.question}
                      {hasError && <AlertCircle className="h-3 w-3 text-destructive" />}
                    </label>
                    {(field.inputType === "text" || field.inputType === "long_text") && (
                      <Input
                        value={(value as string) ?? ""}
                        onChange={(e) => onEdit(field.field, e.target.value)}
                        className="h-10 rounded-xl border-0 bg-background/80 text-sm backdrop-blur-xl"
                      />
                    )}
                    {field.inputType === "time" && (
                      <TimeWheel
                        value={(value as string) ?? ""}
                        onChange={(v) => onEdit(field.field, v)}
                      />
                    )}
                    {field.inputType === "select" && field.options && (
                      <ButtonGroup
                        value={(value as string) ?? ""}
                        options={field.options}
                        onChange={(v) => onEdit(field.field, v)}
                      />
                    )}{" "}
                    {field.inputType === "multi-select" && field.options && (
                      <MultiChips
                        value={(value as string[]) ?? []}
                        options={field.options}
                        onChange={(v) => onEdit(field.field, v)}
                      />
                    )}{" "}
                    {field.inputType === "date" && (
                      <Input
                        type="date"
                        value={(value as string) ?? ""}
                        onChange={(e) => onEdit(field.field, e.target.value)}
                        className="h-9 w-44 rounded-xl border-0 bg-background/80 text-sm backdrop-blur-xl"
                      />
                    )}{" "}
                    {field.inputType === "number" && (
                      <Input
                        type="number"
                        value={(value as number | string | null) ?? ""}
                        onChange={(e) =>
                          onEdit(field.field, e.target.value ? Number(e.target.value) : null)
                        }
                        className="h-9 w-32 rounded-xl border-0 bg-background/80 text-sm backdrop-blur-xl"
                      />
                    )}
                    {field.inputType === "phone" && (
                      <PhoneInput
                        compact
                        value={(value as string) || null}
                        onChange={(v) => onEdit(field.field, v ?? "")}
                      />
                    )}
                    {field.inputType === "toggle" && (
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[11px] text-muted-foreground">{field.subtitle}</p>
                        <AppToggle
                          checked={!!value}
                          onCheckedChange={(v) => onEdit(field.field, v)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </SummarySection>
          </motion.div>
        ))}
        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">{error}</p>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-border/40 bg-background/85 p-5 backdrop-blur-xl">
        <button
          disabled={saving}
          onClick={onConfirm}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white transition-transform disabled:opacity-50 active:scale-[0.97] touch-manipulation",
            onbCtaGradient,
          )}
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : "Save & Start your Daily Rhythm"}
        </button>
      </div>
    </motion.div>
  );
}
