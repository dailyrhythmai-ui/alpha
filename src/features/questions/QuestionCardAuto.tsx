import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ChevronRight } from "lucide-react";
import type { JsonValue, QuestionPlanItem } from "@/features/onboarding/types";
import { QuestionCard } from "@/components/QuestionCard";
import { QuestionField } from "./QuestionField";
import { QuestionPopup } from "./QuestionPopup";
import { formatValuePreview, PROGRESS_INLINE_KINDS, resolveQuestionKind } from "./kinds";

interface QuestionCardAutoProps {
  question: QuestionPlanItem;
  value: JsonValue;
  onSave: (value: JsonValue) => Promise<void> | void;
  /**
   * - "home"     → tap-to-open popup for ALL kinds (current Home behaviour).
   * - "progress" → tap-to-pick kinds (toggle/single/multi) render INLINE on
   *                the card and auto-save; everything else opens the popup.
   */
  mode: "home" | "progress";
  /** Slot for future org-editor affordances (edit / delete buttons). */
  editorAffordance?: ReactNode;
}

/**
 * THE unified question card. Used on both Home and Progress.
 * All input-type behaviour is driven by `kinds.ts` — change once, propagates everywhere.
 */
export function QuestionCardAuto({
  question,
  value,
  onSave,
  mode,
  editorAffordance,
}: QuestionCardAutoProps) {
  const [popupOpen, setPopupOpen] = useState(false);

  const kind = resolveQuestionKind(question);

  // All save confirmations go through the global sonner Toaster
  // (mounted in src/routes/__root.tsx). No more inline "Saved" badges.
  const handleSave = async (next: JsonValue) => {
    await onSave(next);
    toast.success("Saved");
  };

  if (!kind) {
    return (
      <QuestionCard
        prompt={question.prompt}
        hint={`Unsupported response type: ${question.response_type}`}
        affordance={editorAffordance}
      />
    );
  }

  // Inline rendering on Progress for tap-to-pick kinds
  const renderInline = mode === "progress" && PROGRESS_INLINE_KINDS.has(kind);

  if (renderInline) {
    return (
      <QuestionCard
        prompt={question.prompt}
        affordance={editorAffordance}
        hint={
          kind === "multi" && Array.isArray(value) && value.length > 0
            ? `${value.length} selected`
            : undefined
        }
      >
        <QuestionField
          kind={kind}
          value={value}
          options={question.options}
          onChange={() => {
            /* live updates handled by onCommit for tap-to-pick */
          }}
          onCommit={(v) => void handleSave(v)}
        />
      </QuestionCard>
    );
  }

  // Otherwise: card opens the shared popup
  return (
    <>
      <QuestionCard
        prompt={question.prompt}
        hint={formatValuePreview(kind, value, question.options)}
        affordance={editorAffordance}
        onClick={() => setPopupOpen(true)}
        trailing={<ChevronRight className="h-4 w-4 text-muted-foreground" />}
      />
      <QuestionPopup
        open={popupOpen}
        onOpenChange={setPopupOpen}
        title={question.prompt}
        kind={kind}
        options={question.options}
        initialValue={value}
        onSave={(next) => handleSave(next)}
      />
    </>
  );
}
