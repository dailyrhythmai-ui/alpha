/**
 * HabitDeleteSheet — confirm-delete sheet for the locked habit.
 * Lifted from HabitTrackerProgressCard so delete lives on Home.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { GlassSheet, SheetActions } from "@/design-system";
import { cn } from "@/lib/utils";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { deleteHabit } from "@/server/features/habit.functions";

const DELETE_REASONS = [
  { key: "too_hard", label: "Too hard", desc: "The habit was too difficult to maintain" },
  { key: "wrong_habit", label: "Wrong habit", desc: "I picked the wrong habit to track" },
  { key: "not_right_time", label: "Not the right time", desc: "Now isn't the right time for this" },
  { key: "other", label: "Other", desc: "Something else" },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasHabit: boolean;
  onDeleted?: () => void;
}

export function HabitDeleteSheet({ open, onOpenChange, hasHabit, onDeleted }: Props) {
  const [reason, setReason] = useState<string | null>(null);
  const [otherText, setOtherText] = useState("");
  const [busy, setBusy] = useState(false);

  function reset() {
    setReason(null);
    setOtherText("");
  }

  async function handleDelete() {
    if (!hasHabit || busy) return;
    setBusy(true);
    try {
      const reasonKey = (reason ?? "unspecified") as
        | "too_hard"
        | "wrong_habit"
        | "not_right_time"
        | "other"
        | "unspecified";
      const reasonText = reasonKey === "other" ? otherText.trim() : null;
      await callAuthedServerFn(deleteHabit, {
        data: { reason: reasonKey, reason_text: reasonText },
      });
      toast.success("Habit deleted.");
      window.dispatchEvent(new Event("habit:updated"));
      reset();
      onOpenChange(false);
      onDeleted?.();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Couldn't delete habit");
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassSheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
      title="Why delete this habit?"
      eyebrow="Habit tracker"
      footer={
        <SheetActions
          onCancel={() => {
            onOpenChange(false);
            reset();
          }}
          primaryLabel="Confirm delete"
          onPrimary={() => void handleDelete()}
          tone="destructive"
          busy={busy}
        />
      }
    >
      <div className="space-y-2">
        <p className="text-[11px] text-muted-foreground">
          Optional, helps Hugo learn. You can confirm without picking one.
        </p>
        {DELETE_REASONS.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setReason(r.key)}
            className={cn(
              "w-full rounded-2xl border px-3.5 py-3 text-left transition-colors",
              reason === r.key
                ? "border-primary/50 bg-primary/10 text-foreground"
                : "glass-btn text-muted-foreground hover:border-primary/20",
            )}
          >
            <span className="text-[13px] font-medium">{r.label}</span>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{r.desc}</p>
          </button>
        ))}
        {reason === "other" && (
          <Textarea
            placeholder="Tell us more..."
            value={otherText}
            onChange={(e) => setOtherText(e.target.value)}
            className="mt-1 min-h-[72px] resize-none border-border/40 bg-muted/40 text-xs"
          />
        )}
      </div>
    </GlassSheet>
  );
}
