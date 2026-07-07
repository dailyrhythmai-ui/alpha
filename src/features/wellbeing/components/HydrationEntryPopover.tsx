/**
 * Anchored editor for a single hydration entry. Used by `EntryListCard`
 * when a glass chip is tapped: amount stepper (− 1 +) plus a destructive
 * Delete. No time edit — the original log time is preserved.
 */
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2 } from "lucide-react";
import { GlassPopover } from "@/design-system";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { logWellbeingEntry } from "@/server/features/wellbeing/log.functions";
import { deleteAgentTextEntry } from "@/server/features/wellbeing/agent-entry.functions";
import { notifyDataChanged } from "@/lib/events";
import type { WellbeingEntry } from "../hooks/useWellbeingEntries";

interface Props {
  trigger: ReactNode;
  entry: WellbeingEntry;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

export function HydrationEntryPopover({ trigger, entry, open, onOpenChange, onChanged }: Props) {
  const [amount, setAmount] = useState(entry.amount);
  const [busy, setBusy] = useState(false);
  const isAgent =
    (entry.meta as { row_kind?: string } | null)?.row_kind === "agent_text";

  useEffect(() => {
    if (open) setAmount(entry.amount);
  }, [open, entry.amount, entry.id]);

  async function commitAmount(next: number) {
    if (isAgent) return; // agent rows don't support the +/- stepper
    if (next === entry.amount) return;
    setBusy(true);
    try {
      await callAuthedServerFn(logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>, {
        data: { kind: "hydration", op: "update", entryId: entry.id, amount: next },
      });
      notifyDataChanged({ source: "wellbeing", kind: "hydration" });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update");
      setAmount(entry.amount);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      if (isAgent) {
        await callAuthedServerFn(
          deleteAgentTextEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { entryId: entry.id } },
        );
      } else {
        await callAuthedServerFn(
          logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { kind: "hydration", op: "delete", entryId: entry.id } },
        );
      }
      notifyDataChanged({ source: "wellbeing", kind: "hydration" });
      onChanged();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  function step(delta: number) {
    const next = Math.max(0, amount + delta);
    if (next === 0) {
      void remove();
      return;
    }
    setAmount(next);
    void commitAmount(next);
  }

  const time = (() => {
    const d = new Date(entry.at);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  })();

  return (
    <GlassPopover
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      side="top"
      sideOffset={10}
      className="w-[230px] p-3"
    >
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            {isAgent ? "Aria log" : "Glasses"}
          </span>
          {time ? (
            <span className="text-[11px] tabular-nums text-muted-foreground">{time}</span>
          ) : null}
        </div>
        {isAgent ? (
          <div className="rounded-2xl border border-border/40 bg-foreground/5 p-3 text-center">
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {amount}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">
                {amount === 1 ? "glass" : "glasses"}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground/80">
              ≈ {amount * 250} ml
            </div>
            {entry.note ? (
              <div className="mt-1 line-clamp-2 text-[12px] text-muted-foreground">
                "{entry.note}"
              </div>
            ) : null}
          </div>
        ) : (
          <>
          <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Decrease"
            onClick={() => step(-1)}
            disabled={busy}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border/40 bg-foreground/5 text-foreground transition active:scale-[0.94] hover:bg-foreground/10 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <div className="flex-1 text-center text-2xl font-semibold tabular-nums">{amount}</div>
          <button
            type="button"
            aria-label="Increase"
            onClick={() => step(1)}
            disabled={busy}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-primary transition active:scale-[0.94] hover:bg-primary/25 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
          </div>
          <div className="text-center text-[11px] tabular-nums text-muted-foreground/80">
            ≈ {amount * 250} ml
          </div>
          </>
        )}
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className="flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {isAgent ? "Delete entry" : "Delete glass"}
        </button>
      </div>
    </GlassPopover>
  );
}
