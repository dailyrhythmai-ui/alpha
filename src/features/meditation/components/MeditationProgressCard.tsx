/**
 * MeditationProgressCard
 *
 * Standalone progress card injected between "Wind Down" and "Sleep".
 * Click the header to expand a pull-down body with the four meditation
 * questions (minutes, technique, mood before, mood after). Self-loads
 * today's logs from `progress_logs` and writes via `submitProgressEntries`.
 *
 * Replaces the legacy "Other" section bucket on /progress.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Loader2, Brain, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { submitProgressEntries } from "@/server/features/progress.functions";
import { GradientShell } from "@/features/home/components/PromoCard";

const MEDITATION_AGENT_KEY = "meditation_agent";

const KEY_MINUTES = "prg_meditation_minutes";
const KEY_TECHNIQUE = "prg_meditation_technique";
const KEY_MOOD_BEFORE = "prg_meditation_mood_before";
const KEY_MOOD_AFTER = "prg_meditation_mood_after";
const ALL_KEYS = [KEY_MINUTES, KEY_TECHNIQUE, KEY_MOOD_BEFORE, KEY_MOOD_AFTER] as const;

const TECHNIQUE_OPTIONS: { value: string; label: string }[] = [
  { value: "breathwork", label: "Breathwork" },
  { value: "body_scan", label: "Body scan" },
  { value: "guided", label: "Guided" },
  { value: "silent", label: "Silent" },
  { value: "movement", label: "Movement" },
];

const MOOD_OPTIONS: { value: string; label: string }[] = [
  { value: "good", label: "Good" },
  { value: "okay", label: "Okay" },
  { value: "bad", label: "Bad" },
];

type Answers = {
  minutes: number | null;
  technique: string[];
  mood_before: string | null;
  mood_after: string | null;
};

function readNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readString(v: unknown): string | null {
  if (typeof v === "string" && v.length > 0) return v;
  return null;
}

function readStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string" && x.length > 0) as string[];
  if (typeof v === "string" && v.trim().length > 0) {
    return v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

interface Props {
  section?: string;
  logDate: string;
  isToday: boolean;
}

export function MeditationProgressCard({ logDate, isToday }: Props) {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({
    minutes: null,
    technique: [],
    mood_before: null,
    mood_after: null,
  });
  const [minutesDraft, setMinutesDraft] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from("progress_logs")
        .select("question_key, answer")
        .eq("log_date", logDate)
        .in("question_key", ALL_KEYS as unknown as string[]);
      const next: Answers = {
        minutes: null,
        technique: [],
        mood_before: null,
        mood_after: null,
      };
      for (const row of data ?? []) {
        if (row.question_key === KEY_MINUTES) next.minutes = readNumber(row.answer);
        else if (row.question_key === KEY_TECHNIQUE) next.technique = readStringArray(row.answer);
        else if (row.question_key === KEY_MOOD_BEFORE) next.mood_before = readString(row.answer);
        else if (row.question_key === KEY_MOOD_AFTER) next.mood_after = readString(row.answer);
      }
      setAnswers(next);
      setMinutesDraft(next.minutes == null ? "" : String(next.minutes));
    } catch (err) {
      console.error("[meditation-progress] load failed", err);
    } finally {
      setLoading(false);
    }
  }, [logDate]);

  useEffect(() => {
    void load();
  }, [load]);

  async function persist(question_key: string, value: unknown, savingTag: string) {
    if (!isToday) return;
    setSaving(savingTag);
    try {
      await callAuthedServerFn(
        submitProgressEntries as unknown as (a?: unknown) => Promise<unknown>,
        {
          data: {
            log_date: logDate,
            source: "manual",
            entries: [{ question_key, value }],
          },
        },
      );
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Couldn't save");
      await load();
    } finally {
      setSaving(null);
    }
  }

  async function pickTechnique(value: string) {
    const next = answers.technique.includes(value)
      ? answers.technique.filter((v) => v !== value)
      : [...answers.technique, value];
    setAnswers((p) => ({ ...p, technique: next }));
    await persist(KEY_TECHNIQUE, next.length > 0 ? next.join(",") : null, "technique");
  }

  async function pickMood(slot: "before" | "after", value: string) {
    if (slot === "before") {
      const next = answers.mood_before === value ? null : value;
      setAnswers((p) => ({ ...p, mood_before: next }));
      await persist(KEY_MOOD_BEFORE, next, "mood_before");
    } else {
      const next = answers.mood_after === value ? null : value;
      setAnswers((p) => ({ ...p, mood_after: next }));
      await persist(KEY_MOOD_AFTER, next, "mood_after");
    }
  }

  async function commitMinutes() {
    const trimmed = minutesDraft.trim();
    if (trimmed === "") {
      if (answers.minutes !== null) {
        setAnswers((p) => ({ ...p, minutes: null }));
        await persist(KEY_MINUTES, null, "minutes");
      }
      return;
    }
    const n = Math.max(0, Math.min(240, Math.round(Number(trimmed))));
    if (!Number.isFinite(n)) return;
    if (n === answers.minutes) return;
    setAnswers((p) => ({ ...p, minutes: n }));
    setMinutesDraft(String(n));
    await persist(KEY_MINUTES, n, "minutes");
  }

  const summary = useMemo(() => {
    const bits: string[] = [];
    if (answers.minutes != null) bits.push(`${answers.minutes} min`);
    if (answers.technique.length > 0) {
      const lbls = answers.technique
        .map((v) => TECHNIQUE_OPTIONS.find((t) => t.value === v)?.label)
        .filter(Boolean);
      if (lbls.length) bits.push(lbls.join(", "));
    }
    return bits.length ? bits.join(" · ") : "Tap to log a session";
  }, [answers]);

  const anyLogged =
    answers.minutes != null ||
    answers.technique.length > 0 ||
    !!answers.mood_before ||
    !!answers.mood_after;

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(MEDITATION_AGENT_KEY)) return null;

  if (loading) {
    return (
      <GradientShell accent="indigo" className="p-4">
        <div className="flex items-center gap-3 text-[11px] text-white/70">
          <Loader2 className="h-4 w-4 animate-spin text-white/80" />
          Loading meditation…
        </div>
      </GradientShell>
    );
  }

  return (
    <GradientShell accent="indigo" className="p-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 text-left"
        aria-expanded={open}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white backdrop-blur-sm">
          <Brain className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Meditation</p>
          <p className="mt-0.5 truncate text-[11px] leading-snug text-white/80">
            {summary}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-white/80 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
              {/* Minutes */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  How many minutes did you meditate?
                </p>
                <div className="relative">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={240}
                    disabled={!isToday}
                    value={minutesDraft}
                    onChange={(e) => setMinutesDraft(e.target.value)}
                    onBlur={() => void commitMinutes()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    placeholder="0"
                    className={cn(
                      "w-full rounded-lg border bg-white/10 px-3 py-2.5 pr-16 text-sm font-medium text-white placeholder:text-white/40 backdrop-blur-sm outline-none disabled:opacity-60",
                      "border-white/15 focus:border-white/40",
                    )}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/60">
                    {saving === "minutes" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-white/70" />
                    ) : (
                      "minutes"
                    )}
                  </span>
                </div>
              </div>

              {/* Technique */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  Which technique did you use?
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {TECHNIQUE_OPTIONS.map((opt) => {
                    const selected = answers.technique.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!isToday || saving === "technique"}
                        onClick={() => void pickTechnique(opt.value)}
                        className={cn(
                          "flex w-full items-center justify-center rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors disabled:opacity-60",
                          selected
                            ? "border-white/50 bg-white/25 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]"
                            : "border-white/15 bg-white/10 text-white/85 backdrop-blur-sm hover:bg-white/15",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mood before */}
              <MoodRow
                label="How were you feeling before?"
                value={answers.mood_before}
                disabled={!isToday || saving === "mood_before"}
                onPick={(v) => void pickMood("before", v)}
              />

              {/* Mood after */}
              <MoodRow
                label="How were you feeling after?"
                value={answers.mood_after}
                disabled={!isToday || saving === "mood_after"}
                onPick={(v) => void pickMood("after", v)}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </GradientShell>
  );
}

const MOOD_SELECTED_CLS: Record<string, string> = {
  good: "border-success/60 bg-success/20 text-white",
  okay: "border-amber-400/60 bg-amber-400/20 text-white",
  bad: "border-destructive/60 bg-destructive/20 text-white",
};

function MoodRow({
  label,
  value,
  disabled,
  onPick,
}: {
  label: string;
  value: string | null;
  disabled: boolean;
  onPick: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">{label}</p>
      <div className="flex gap-1.5">
        {MOOD_OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              onClick={() => onPick(opt.value)}
              className={cn(
                "flex-1 rounded-lg border py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                selected
                  ? MOOD_SELECTED_CLS[opt.value] ?? "border-white/40 bg-white/20 text-white"
                  : "border-white/15 bg-white/10 text-white/85 backdrop-blur-sm hover:bg-white/15",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}