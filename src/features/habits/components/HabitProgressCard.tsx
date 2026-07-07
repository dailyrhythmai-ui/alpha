/**
 * HabitProgressCard
 *
 * Daily logging UI for the user's locked habit. Setup and delete now
 * live on the Home Habit card (HabitHomeCard). When no habit is locked,
 * this card shows a hint pointing to Home.
 *
 * Logging path: submitProgressEntries → progress_logs.prg_habit_completion.
 * Habit data lives in the same table as every other structured progress
 * answer so the analytics pipeline picks it up automatically; this card
 * is purely a richer UI layer over that one row.
 */
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { todayIsoInZone, browserTimezone } from "@/lib/local-date";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getHabit } from "@/server/features/habit.functions";
import { submitProgressEntries } from "@/server/features/progress.functions";
import { HabitSetupSheet } from "./HabitSetupSheet";
import { HabitDeleteSheet } from "./HabitDeleteSheet";

const HABIT_AGENT_KEY = "habit_agent";
const QUESTION_KEY = "prg_habit_completion";

type HabitValue = "done" | "partial" | "not_done";

const STATUS_BUTTONS: { key: HabitValue; label: string; activeClass: string }[] = [
  {
    key: "done",
    label: "Done",
    activeClass: "bg-emerald-500/20 border-emerald-500/50 text-emerald-400",
  },
  {
    key: "partial",
    label: "Partial",
    activeClass: "bg-amber-500/20 border-amber-500/50 text-amber-400",
  },
  {
    key: "not_done",
    label: "Not done",
    activeClass: "bg-red-500/20 border-red-500/50 text-red-400",
  },
];

function readValue(answer: unknown): HabitValue | null {
  if (answer && typeof answer === "object" && "value" in (answer as Record<string, unknown>)) {
    const v = (answer as { value: unknown }).value;
    if (v === "done" || v === "partial" || v === "not_done") return v;
  }
  return null;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(45,90%,55%)]">
      <div className="relative overflow-hidden rounded-2xl bg-background/10 p-4 backdrop-blur-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-agent-blue-mid/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-[hsl(45,90%,55%)]/15 blur-2xl" />
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}

export function HabitProgressCard() {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const tz = browserTimezone();
  const today = todayIsoInZone(tz);

  const [loading, setLoading] = useState(true);
  const [hasHabit, setHasHabit] = useState(false);
  const [todayStatus, setTodayStatus] = useState<HabitValue | null>(null);
  const [saving, setSaving] = useState<HabitValue | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [habitRes, logRes] = await Promise.all([
        callAuthedServerFn(getHabit),
        supabase
          .from("progress_logs")
          .select("answer, updated_at")
          .eq("question_key", QUESTION_KEY)
          .eq("log_date", today)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      setHasHabit(!!habitRes?.text);
      setTodayStatus(logRes.data ? readValue(logRes.data.answer) : null);
    } catch (err) {
      console.error("[habit-tracker] load failed", err);
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("habit:updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("habit:updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  async function pick(value: HabitValue) {
    if (saving) return;
    setSaving(value);
    try {
      const next = todayStatus === value ? null : value;
      await callAuthedServerFn(
        submitProgressEntries as unknown as (a?: unknown) => Promise<unknown>,
        {
          data: {
            log_date: today,
            source: "manual",
            entries: [
              {
                question_key: QUESTION_KEY,
                value: next === null ? null : { value: next },
              },
            ],
            tz,
          },
        },
      );
      setTodayStatus(next);
      if (next)
        toast.success(`Habit logged: ${STATUS_BUTTONS.find((b) => b.key === next)?.label}`);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Couldn't log habit");
    } finally {
      setSaving(null);
    }
  }

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(HABIT_AGENT_KEY)) return null;

  if (loading) {
    return (
      <Shell>
        <div className="flex items-center gap-3 text-[11px] text-white/70">
          <Loader2 className="h-4 w-4 animate-spin text-white/80" />
          Loading habit tracker…
        </div>
      </Shell>
    );
  }

  if (!hasHabit) {
    return (
      <>
        <Shell>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <Target className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">Habit tracker</p>
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                Lock a habit to start tracking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              aria-label="Set up habit"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </Shell>
        <HabitSetupSheet
          open={setupOpen}
          onOpenChange={setSetupOpen}
          onLocked={() => {
            void load();
            window.dispatchEvent(new Event("habit:updated"));
          }}
        />
      </>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Shell>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <Target className="h-4 w-4" />
            </div>
            <p className="flex-1 text-sm font-semibold text-white">
              Have you achieved your habit today?
            </p>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete habit"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex gap-2">
            {STATUS_BUTTONS.map((btn) => {
              const selected = todayStatus === btn.key;
              const isSaving = saving === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={saving !== null}
                  onClick={() => void pick(btn.key)}
                  className={cn(
                    "flex-1 rounded-lg border py-2.5 text-xs font-medium transition-colors disabled:opacity-60",
                    selected
                      ? btn.activeClass
                      : "border-white/15 bg-white/10 text-white/85 backdrop-blur-sm hover:bg-white/15",
                  )}
                >
                  {isSaving ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </Shell>
      <HabitDeleteSheet
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        hasHabit={hasHabit}
        onDeleted={() => {
          void load();
          window.dispatchEvent(new Event("habit:updated"));
        }}
      />
    </motion.section>
  );
}
