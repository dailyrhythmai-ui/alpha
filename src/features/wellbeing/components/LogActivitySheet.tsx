import { useState } from "react";
import { toast } from "sonner";
import { GlassSheet, SheetActions } from "@/design-system";
import { Loader2, Sparkles } from "lucide-react";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { estimateActivityKcal } from "@/server/features/wellbeing/estimate.functions";
import { logWellbeingEntry } from "@/server/features/wellbeing/log.functions";
import {
  updateAgentTextEntry,
  deleteAgentTextEntry,
} from "@/server/features/wellbeing/agent-entry.functions";
import { notifyDataChanged } from "@/lib/events";
import { nowHHMM, formatHHMM, combineDateAndTime, browserTz } from "../lib/time";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Calendar day this sheet writes to (YYYY-MM-DD, local). */
  logDate: string;
  editEntry?: {
    id: string;
    amount: number;
    note: string | null;
    meta: Record<string, unknown> | null;
    at: string;
  } | null;
}

interface Estimate {
  minutes: number;
  kcal: number;
  type: string;
  confidence: number;
}

export function LogActivitySheet({ open, onOpenChange, logDate, editEntry }: Props) {
  const isEdit = Boolean(editEntry);
  const isAgentEdit =
    isEdit &&
    (editEntry?.meta as { row_kind?: string } | null)?.row_kind === "agent_text";
  const editMinutes = (() => {
    const m = editEntry?.meta?.minutes;
    return typeof m === "number" ? m : Number(m) || 0;
  })();
  const editType = (() => {
    const t = editEntry?.meta?.type;
    return typeof t === "string" ? t : "activity";
  })();
  const [text, setText] = useState(editEntry?.note ?? "");
  const [estimating, setEstimating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(
    isEdit
      ? { kcal: editEntry?.amount ?? 0, minutes: editMinutes, type: editType, confidence: 1 }
      : null,
  );
  const [kcalOverride, setKcalOverride] = useState(isEdit ? String(editEntry?.amount ?? "") : "");
  const [minOverride, setMinOverride] = useState(isEdit ? String(editMinutes) : "");
  const [time, setTime] = useState<string>(
    isEdit ? formatHHMM(editEntry?.at) : nowHHMM(),
  );

  function reset() {
    if (isEdit) return;
    setText("");
    setEstimate(null);
    setKcalOverride("");
    setMinOverride("");
    setTime(nowHHMM());
  }

  async function runEstimate() {
    if (!text.trim() || estimating) return;
    setEstimating(true);
    try {
      const res = (await callAuthedServerFn(
        estimateActivityKcal as unknown as (a?: unknown) => Promise<unknown>,
        { data: { text: text.trim() } },
      )) as Estimate;
      setEstimate(res);
      setKcalOverride(String(res.kcal));
      setMinOverride(String(res.minutes));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/payment_required|402/i.test(msg)) {
        toast.error("AI credits exhausted, add credits in Settings → Workspace → Usage, or enter calories manually below.");
        setEstimate({ kcal: 0, minutes: 0, type: "activity", confidence: 0 });
      } else if (/rate_limit|429/i.test(msg)) {
        toast.error("AI is rate-limited, try again in a moment.");
      } else {
        toast.error(msg || "Could not estimate");
      }
    } finally {
      setEstimating(false);
    }
  }

  async function save() {
    const kcal = Math.round(Number(kcalOverride));
    const minutes = Math.round(Number(minOverride));
    if (!Number.isFinite(kcal) || kcal <= 0) {
      toast.error("Enter a calorie amount");
      return;
    }
    if (isAgentEdit && !text.trim()) {
      toast.error("Add a description");
      return;
    }
    setSaving(true);
    try {
      const at = combineDateAndTime(logDate, time);
      const tz = browserTz();
      if (isAgentEdit) {
        await callAuthedServerFn(
          updateAgentTextEntry as unknown as (a?: unknown) => Promise<unknown>,
          {
            data: {
              entryId: editEntry!.id,
              note: text.trim(),
              amount: kcal,
              minutes: Number.isFinite(minutes) ? minutes : undefined,
            },
          },
        );
      } else {
        await callAuthedServerFn(
          logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>,
          {
            data: {
              kind: "activity",
              op: isEdit ? "update" : "add",
              entryId: isEdit ? editEntry!.id : undefined,
              amount: kcal,
              note: text.trim() || undefined,
              at,
              tz,
              meta: estimate
                ? {
                    minutes: Number.isFinite(minutes) ? minutes : estimate.minutes,
                    type: estimate.type,
                    confidence: estimate.confidence,
                  }
                : undefined,
            },
          },
        );
      }
      notifyDataChanged({ source: "wellbeing", kind: "activity" });
      toast.success(isEdit ? `Updated to ${kcal} kcal` : `Logged ${kcal} kcal`);
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!isEdit || !editEntry) return;
    setDeleting(true);
    try {
      if (isAgentEdit) {
        await callAuthedServerFn(
          deleteAgentTextEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { entryId: editEntry.id } },
        );
      } else {
        await callAuthedServerFn(
          logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { kind: "activity", op: "delete", entryId: editEntry.id } },
        );
      }
      notifyDataChanged({ source: "wellbeing", kind: "activity" });
      toast.success("Activity removed");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <GlassSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title={isEdit ? "Edit activity" : "Log activity"}
      eyebrow="Activity"
      busy={saving || deleting}
      footer={
        <SheetActions
          onCancel={() => onOpenChange(false)}
          primaryLabel="Save"
          onPrimary={save}
          busy={saving || estimating || deleting}
          primaryDisabled={!(Number(kcalOverride) > 0)}
          secondaryLabel={isEdit ? "Delete" : undefined}
          onSecondary={isEdit ? remove : undefined}
        />
      }
    >
      <div className="space-y-3 pb-1">
        <label className="block">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            What did you do?
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. 30 min brisk walk"
            rows={2}
            className="mt-1.5 w-full resize-none rounded-2xl border border-border/40 bg-foreground/5 p-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary/40 focus:outline-none"
          />
        </label>

        <div className="space-y-2 rounded-2xl border border-border/40 bg-foreground/5 p-2.5">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            Minutes &amp; calories
            {estimate && estimate.confidence < 0.4 ? (
              <span className="ml-2 normal-case tracking-normal text-amber-500">low confidence</span>
            ) : null}
          </span>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              inputMode="numeric"
              value={minOverride}
              onChange={(e) => setMinOverride(e.target.value)}
              placeholder="min"
              className="h-11 w-full rounded-2xl border border-border/40 bg-foreground/5 px-3 text-sm font-semibold text-foreground placeholder:text-muted-foreground/60 focus:border-primary/40 focus:outline-none"
            />
            <input
              type="number"
              inputMode="numeric"
              value={kcalOverride}
              onChange={(e) => setKcalOverride(e.target.value)}
              placeholder="kcal"
              className="h-11 w-full rounded-2xl border border-border/40 bg-foreground/5 px-3 text-sm font-semibold text-foreground placeholder:text-muted-foreground/60 focus:border-primary/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={runEstimate}
              disabled={!text.trim() || estimating}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-white/30 bg-gradient-to-r from-[hsl(220,80%,35%)]/72 via-[hsl(200,80%,55%)]/68 to-[hsl(145,72%,42%)]/72 px-2 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_hsl(200,80%,55%/0.62)] backdrop-blur-xl transition active:scale-[0.98] hover:from-[hsl(220,80%,35%)]/82 hover:via-[hsl(200,80%,55%)]/78 hover:to-[hsl(145,72%,42%)]/82 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {estimating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {estimating ? "…" : "Estimate"}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              Time
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{time}</span>
          </div>
          <TimeWheel value={time} onChange={setTime} height={140} />
        </div>
      </div>
    </GlassSheet>
  );
}
