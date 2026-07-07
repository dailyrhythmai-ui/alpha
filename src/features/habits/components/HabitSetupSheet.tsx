/**
 * HabitSetupSheet — bottom sheet to lock the user's daily habit.
 * Lifted from HabitTrackerProgressCard so setup lives on Home.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { GlassSheet, SheetActions } from "@/design-system";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { setHabit } from "@/server/features/habit.functions";

const SUGGESTIONS = [
  "Less screen time",
  "More family time",
  "Less social media",
  "Finish work on time",
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLocked?: () => void;
}

export function HabitSetupSheet({ open, onOpenChange, onLocked }: Props) {
  const [text, setText] = useState("");
  const [locking, setLocking] = useState(false);

  async function handleLock() {
    const trimmed = text.trim();
    if (!trimmed || locking) return;
    setLocking(true);
    try {
      await callAuthedServerFn(setHabit, { data: { text: trimmed } });
      toast.success("Habit locked.");
      window.dispatchEvent(new Event("habit:updated"));
      setText("");
      onOpenChange(false);
      onLocked?.();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Couldn't lock habit");
    } finally {
      setLocking(false);
    }
  }

  return (
    <GlassSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Lock your habit"
      eyebrow="Habit tracker"
      footer={
        <SheetActions
          onCancel={() => onOpenChange(false)}
          primaryLabel="Lock habit"
          onPrimary={() => void handleLock()}
          primaryDisabled={!text.trim()}
          busy={locking}
        />
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          If you had to change one habit and turn it into a routine, what would it be?
        </p>
        <Textarea
          placeholder="e.g. I want to drink more water throughout the day…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-h-[64px] resize-none border-border/40 bg-muted/40 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setText(s)}
              className="w-full rounded-xl border border-border/40 bg-muted/40 px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground/80">
          Once locked, you can't change this for 30 days. You can delete the habit and start again.
        </p>
      </div>
    </GlassSheet>
  );
}
