/**
 * Anchored "Add earlier" picker for hydration. Lets the user log N glasses
 * at a specific time of day (the clock button next to the chips `+` tile).
 *
 * - Amount stepper (1–10, default 1)
 * - `TimeWheel` (15-min increments, default = now)
 * - Save → calls `logWellbeingEntry` with `{ at, amount, tz }` so the
 *   server routes to the correct local `log_date` (works for today's view
 *   and for past-date views — uses the page's `logDate` as the calendar
 *   day, the wheel picks hour/minute).
 */
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { GlassPopover } from "@/design-system";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { logWellbeingEntry } from "@/server/features/wellbeing/log.functions";
import { notifyDataChanged } from "@/lib/events";
import { nowHHMM, combineDateAndTime, browserTz } from "../lib/time";

interface Props {
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** YYYY-MM-DD for the day shown on the Progress page. */
  logDate: string;
  onSaved: () => void;
}

export function AddHydrationAtPopover({ trigger, open, onOpenChange, logDate, onSaved }: Props) {
  const [amount, setAmount] = useState(1);
  const [time, setTime] = useState<string>(() => nowHHMM());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount(1);
      setTime(nowHHMM());
    }
  }, [open]);

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      const at = combineDateAndTime(logDate, time);
      const tz = browserTz();
      await callAuthedServerFn(logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>, {
        data: { kind: "hydration", op: "add", amount, at, tz },
      });
      notifyDataChanged({ source: "wellbeing", kind: "hydration" });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not log glass");
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassPopover
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      side="top"
      sideOffset={10}
      className="w-[260px] p-3"
    >
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            Log glass
          </span>
          <span className="text-[11px] tabular-nums text-muted-foreground">{time}</span>
        </div>

        {/* Amount stepper */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Decrease"
            onClick={() => setAmount((a) => Math.max(1, a - 1))}
            disabled={busy || amount <= 1}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border/40 bg-foreground/5 text-foreground transition active:scale-[0.94] hover:bg-foreground/10 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <div className="flex-1 text-center">
            <div className="text-2xl font-semibold tabular-nums leading-none">{amount}</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {amount === 1 ? "glass" : "glasses"} · ≈ {amount * 250} ml
            </div>
          </div>
          <button
            type="button"
            aria-label="Increase"
            onClick={() => setAmount((a) => Math.min(10, a + 1))}
            disabled={busy || amount >= 10}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-primary transition active:scale-[0.94] hover:bg-primary/25 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Time wheel */}
        <TimeWheel value={time} onChange={setTime} height={140} />

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={busy}
            className="flex-1 rounded-full px-3 py-2 text-[12px] font-medium text-muted-foreground transition hover:bg-foreground/5 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="flex-1 rounded-full bg-primary px-3 py-2 text-[12px] font-semibold text-primary-foreground transition active:scale-[0.98] hover:bg-primary/90 disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </GlassPopover>
  );
}