import { useState } from "react";
import { toast } from "sonner";
import { QuestionPopup, resolveQuestionKind } from "@/features/questions";
import { submitProgressEntries } from "@/server/features/progress.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged } from "@/lib/events";
import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";

interface Props {
  question: QuestionPlanItem | null;
  logDate: string;
  initialValue: JsonValue | null;
  onClose: () => void;
}

/**
 * Foundation-style "log today" bottom sheet. Reuses QuestionPopup +
 * QuestionField so chips/yes-no/time look identical to /progress, and writes
 * through the same `submitProgressEntries` server fn.
 */
export function ProgressLogSheet({ question, logDate, initialValue, onClose }: Props) {
  const [open, setOpen] = useState(true);
  if (!question) return null;
  const kind = resolveQuestionKind(question);
  return (
    <QuestionPopup
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) onClose();
      }}
      title={question.prompt}
      kind={kind}
      options={question.options}
      initialValue={initialValue ?? null}
      onSave={async (value) => {
        try {
          await callAuthedServerFn(submitProgressEntries, {
            data: {
              log_date: logDate,
              source: "manual",
              entries: [{ question_key: question.key, value }],
            },
          });
          notifyDataChanged({ source: "home_log", question_key: question.key });
          toast.success("Logged");
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Failed to log");
        }
      }}
    />
  );
}
