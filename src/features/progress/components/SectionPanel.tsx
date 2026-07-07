import { Fragment, useState, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { QuestionPopup } from "@/features/questions/QuestionPopup";
import {
  formatValuePreview,
  resolveQuestionKind,
  type QuestionKind,
} from "@/features/questions/kinds";
import { compileVisibility } from "@/features/onboarding/visibility";
import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";
import { ProgressDivider } from "./ProgressFieldRow";
import { FeelingPicker } from "./FeelingPicker";
import { IosToggleRow } from "./IosToggleRow";
import { ReflectionInput } from "./ReflectionInput";
import { MoodCompound, asStringArray } from "./MoodCompound";
import { WellnessHelpSheet } from "./WellnessHelpSheet";
import {
  getQuestionIcon,
  isFeelingStyle,
  isIosToggleStyle,
  getHelpCategory,
  isHiddenByFallback,
  type WellnessHelpCategory,
} from "./questionMeta";
import { cn } from "@/lib/utils";

interface SectionPanelProps {
  questions: QuestionPlanItem[];
  answers: Record<string, JsonValue>;
  setAnswer: (key: string, value: JsonValue) => Promise<void> | void;
  metaByKey?: Record<string, { updated_at?: string }>;
}

export function SectionPanel({ questions, answers, setAnswer, metaByKey }: SectionPanelProps) {
  const [helpOpen, setHelpOpen] = useState<WellnessHelpCategory | null>(null);

  // Identify a partner mood-tags question (consumed inside the mood compound).
  const moodTagsQ = questions.find((q) => q.key === "prg_mood_tags") ?? null;

  // Build visible question list using metadata.visible_when first, then a small fallback.
  const answersForVisibility: Record<string, unknown> = answers;
  const visibleQuestions = questions.filter((q) => {
    // mood_tags is rendered inside MoodCompound — always hide as a standalone row.
    if (q.key === "prg_mood_tags") return false;
    const compiled = compileVisibility(q.metadata?.visible_when ?? q.metadata?.conditional_logic);
    if (compiled && !compiled(answersForVisibility)) return false;
    if (isHiddenByFallback(q.key, answersForVisibility)) return false;
    return true;
  });

  // Silent save for chips/toggles; heavier popup/reflection rows toast on Save.
  const save = async (key: string, next: JsonValue) => {
    await setAnswer(key, next);
  };
  const saveWithToast = async (key: string, next: JsonValue) => {
    await setAnswer(key, next);
    toast.success("Saved");
  };

  return (
    <div className="glass-card p-4">
      {visibleQuestions.map((q, idx) => {
        const kind = resolveQuestionKind(q);
        const value = answers[q.key] ?? null;
        const Icon = getQuestionIcon(q.key, q.metadata);
        const helpCategory = getHelpCategory(q.key);

        // Mood compound: status + tags rendered together
        if (q.key === "prg_mood_status") {
          return (
            <Fragment key={q.key}>
              {idx > 0 ? <ProgressDivider className="my-4" /> : null}
              <QuestionRowFrame icon={Icon} prompt={q.prompt}>
                <MoodCompound
                  statusQuestion={q}
                  tagsQuestion={moodTagsQ}
                  statusValue={value == null ? null : String(value)}
                  tagsValue={asStringArray(answers[moodTagsQ?.key ?? ""] ?? null)}
                  onStatusChange={(next) => save(q.key, next)}
                  onTagsChange={(next) => (moodTagsQ ? save(moodTagsQ.key, next) : undefined)}
                />
              </QuestionRowFrame>
            </Fragment>
          );
        }

        return (
          <Fragment key={q.key}>
            {idx > 0 ? <ProgressDivider className="my-4" /> : null}
            <QuestionRow
              question={q}
              kind={kind}
              icon={Icon}
              value={value}
              helpCategory={helpCategory}
              onOpenHelp={(c) => setHelpOpen(c)}
              onSave={(next) => save(q.key, next)}
              onSaveWithToast={(next) => saveWithToast(q.key, next)}
              lastSavedAt={metaByKey?.[q.key]?.updated_at}
            />
          </Fragment>
        );
      })}

      {helpOpen ? (
        <WellnessHelpSheet open onOpenChange={(o) => !o && setHelpOpen(null)} category={helpOpen} />
      ) : null}
    </div>
  );
}

function QuestionRowFrame({
  icon: Icon,
  prompt,
  trailing,
  children,
}: {
  icon: LucideIcon | null;
  prompt: string;
  trailing?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" /> : null}
          <p className="text-sm font-medium text-foreground/90">{prompt}</p>
        </div>
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>
      {children ? <div>{children}</div> : null}
    </div>
  );
}

function QuestionRow({
  question,
  kind,
  icon,
  value,
  helpCategory,
  onOpenHelp,
  onSave,
  onSaveWithToast,
  lastSavedAt,
}: {
  question: QuestionPlanItem;
  kind: QuestionKind;
  icon: LucideIcon | null;
  value: JsonValue;
  helpCategory: WellnessHelpCategory | null;
  onOpenHelp: (c: WellnessHelpCategory) => void;
  onSave: (value: JsonValue) => Promise<void> | void;
  onSaveWithToast: (value: JsonValue) => Promise<void> | void;
  lastSavedAt?: string;
}) {
  const opts = question.options ?? [];

  // ── Long text → reflection textarea + Save
  if (question.response_type === "long_text" || kind === "long_text") {
    const current = value == null ? "" : String(value);
    return (
      <QuestionRowFrame icon={icon} prompt={question.prompt}>
        <ReflectionInput
          value={current}
          onSave={(v) => onSaveWithToast(v)}
          lastSavedAt={lastSavedAt}
        />
      </QuestionRowFrame>
    );
  }

  // ── Toggle: iOS toggle for working_today / working_from_home; otherwise Yes/No chips
  if (kind === "toggle") {
    if (isIosToggleStyle(question.key)) {
      const checked = value === true || value === "true";
      return (
        <IosToggleRow
          icon={icon}
          prompt={question.prompt}
          checked={checked}
          onChange={(next) => void onSave(next)}
        />
      );
    }
    const isYes = value === true || value === "true";
    const isNo = value === false || value === "false";
    return (
      <QuestionRowFrame
        icon={icon}
        prompt={question.prompt}
        trailing={
          <div className="flex gap-2">
            <CompactChip
              label="Yes"
              selected={isYes}
              onClick={() => void onSave(isYes ? null : true)}
            />
            <CompactChip
              label="No"
              selected={isNo}
              onClick={() => void onSave(isNo ? null : false)}
            />
          </div>
        }
      />
    );
  }

  // ── Feeling-style single select (good/okay/bad), with optional Help chip
  if (kind === "single" && isFeelingStyle(question)) {
    const current = value == null ? null : String(value);
    return (
      <QuestionRowFrame
        icon={icon}
        prompt={question.prompt}
        trailing={
          helpCategory ? (
            <button
              type="button"
              onClick={() => onOpenHelp(helpCategory)}
              className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20"
            >
              Help
            </button>
          ) : null
        }
      >
        <FeelingPicker
          questionKey={question.key}
          options={opts}
          value={current}
          onChange={(next) => void onSave(next)}
        />
      </QuestionRowFrame>
    );
  }

  // ── Single / multi: wrapped chips
  if (kind === "single" || kind === "multi") {
    const isMulti = kind === "multi";
    const currentArr = isMulti ? (Array.isArray(value) ? value.map(String) : []) : [];
    const currentStr = !isMulti ? (value == null ? "" : String(value)) : "";
    return (
      <QuestionRowFrame icon={icon} prompt={question.prompt}>
        <div
          className={cn(
            "gap-2",
            isMulti ? "flex flex-wrap" : "grid grid-cols-2",
          )}
        >
          {opts.map((o) => {
            const selected = isMulti ? currentArr.includes(o.value) : currentStr === o.value;
            return (
              <CompactChip
                key={o.value}
                label={o.label}
                selected={selected}
                fullWidth={!isMulti}
                onClick={() => {
                  if (isMulti) {
                    const next = selected
                      ? currentArr.filter((v) => v !== o.value)
                      : [...currentArr, o.value];
                    void onSave(next);
                  } else {
                    // Re-tapping the same chip is a no-op (Foundation behavior).
                    if (!selected) void onSave(o.value);
                  }
                }}
              />
            );
          })}
        </div>
      </QuestionRowFrame>
    );
  }

  // ── time / date / number / text / phone / postcode → tap pill → QuestionPopup
  return (
    <PopupRow question={question} kind={kind} value={value} onSave={onSaveWithToast} icon={icon} />
  );
}

function PopupRow({
  question,
  kind,
  value,
  onSave,
  icon,
}: {
  question: QuestionPlanItem;
  kind: QuestionKind;
  value: JsonValue;
  onSave: (value: JsonValue) => Promise<void> | void;
  icon: LucideIcon | null;
}) {
  const [open, setOpen] = useState(false);
  const hasValue = value != null && value !== "";
  const preview = hasValue ? formatValuePreview(kind, value, question.options) : "Set";

  return (
    <>
      <QuestionRowFrame
        icon={icon}
        prompt={question.prompt}
        trailing={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              "inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
              hasValue
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border/30 bg-transparent text-muted-foreground hover:border-primary/20",
            )}
          >
            <span className="max-w-[140px] truncate">{preview}</span>
            <ChevronRight className="h-3.5 w-3.5 opacity-70" />
          </button>
        }
      />
      <QuestionPopup
        open={open}
        onOpenChange={setOpen}
        title={question.prompt}
        kind={kind}
        options={question.options}
        initialValue={value}
        onSave={(next) => onSave(next)}
      />
    </>
  );
}

function CompactChip({
  label,
  selected,
  onClick,
  fullWidth,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  fullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.95]",
        fullWidth && "w-full",
        selected
          ? "border border-primary/30 bg-primary/15 text-primary ring-1 ring-primary/20"
          : "border border-border/30 bg-transparent text-muted-foreground hover:border-primary/20",
      )}
    >
      <span className="text-center leading-tight whitespace-normal">{label}</span>
    </button>
  );
}
