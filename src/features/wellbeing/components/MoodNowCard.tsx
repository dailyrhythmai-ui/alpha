import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged } from "@/lib/events";
import { QuestionPopup } from "@/features/questions/QuestionPopup";
import { logReflectionNote } from "@/server/features/wellbeing/log.functions";
import { getMoodTagTone, type FeelingTone } from "@/features/progress";
import { useTodayMoodTags } from "../hooks/useTodayMoodTags";
import { useTodayReflection } from "../hooks/useTodayReflection";
import type { JsonValue } from "@/features/onboarding/types";
import { ReflectionTimeline } from "./ReflectionTimeline";
import { DayToneRow } from "./DayToneRow";

const TONE_DOT: Record<"good" | "okay" | "bad", string> = {
  good: "bg-emerald-400",
  okay: "bg-amber-400",
  bad: "bg-rose-400",
};

const TONE_BADGE: Record<FeelingTone, string> = {
  good: "bg-emerald-500 text-white",
  okay: "bg-amber-500 text-white",
  bad: "bg-rose-500 text-white",
  neutral: "bg-primary text-primary-foreground",
};

const TONE_CHIP_SELECTED: Record<FeelingTone, string> = {
  good: "border-emerald-400/50 bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400/30",
  okay: "border-amber-400/50 bg-amber-400/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/30",
  bad: "border-rose-400/50 bg-rose-400/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400/30",
  neutral: "border-primary/30 bg-primary/15 text-primary ring-1 ring-primary/20",
};

const TONE_TEXT: Record<"good" | "okay" | "bad", string> = {
  good: "text-emerald-600 dark:text-emerald-300",
  okay: "text-amber-600 dark:text-amber-300",
  bad: "text-rose-600 dark:text-rose-300",
};

type MoodNowCardVariant = "home" | "progress";

export function MoodNowCard({ variant = "home" }: { variant?: MoodNowCardVariant } = {}) {
  const { loading, options, entries, counts, tally, addTap, removeTap, busy } = useTodayMoodTags();
  const reflection = useTodayReflection();
  const noteTone = variant === "home" ? reflection.tone : null;
  const [noteOpen, setNoteOpen] = useState(false);
  const [expandedTag, setExpandedTag] = useState<string | null>(null);
  const [bumped, setBumped] = useState<string | null>(null);
  const prevCountsRef = useRef<Record<string, number>>({});

  // Detect a count increment per tag and pulse its badge briefly.
  useEffect(() => {
    const prev = prevCountsRef.current;
    let bumpedTag: string | null = null;
    for (const [tag, c] of Object.entries(counts)) {
      if ((prev[tag] ?? 0) < c) {
        bumpedTag = tag;
        break;
      }
    }
    prevCountsRef.current = { ...counts };
    if (bumpedTag) {
      setBumped(bumpedTag);
      const id = window.setTimeout(() => setBumped(null), 280);
      return () => window.clearTimeout(id);
    }
  }, [counts]);

  // Home tally folds in the reflection-note tone so the header reflects the
  // full picture; Progress shows raw tag tally only.
  const headerTally = {
    good: tally.good + (noteTone === "good" ? 1 : 0),
    okay: tally.okay + (noteTone === "okay" ? 1 : 0),
    bad: tally.bad + (noteTone === "bad" ? 1 : 0),
  };

  async function saveNote(next: JsonValue) {
    const text = typeof next === "string" ? next.trim() : "";
    if (!text) {
      toast.error("Note can't be empty");
      throw new Error("empty");
    }
    const res = (await callAuthedServerFn(
      logReflectionNote as unknown as (
        a?: unknown,
      ) => Promise<{ tone: "good" | "okay" | "bad" | null }>,
      { data: { text } },
    )) as { tone: "good" | "okay" | "bad" | null } | null;
    notifyDataChanged({ source: "reflection" });
    if (res?.tone) {
      toast.success(`Note added · classified as ${res.tone}`);
    } else {
      toast.success("Note added to today's reflection");
    }
  }

  const labelByValue = new Map(options.map((o) => [o.value, o.label] as const));

  function fmtTime(at: string): string {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  // Group entries by tag, sorted by most-recent activity first.
  const grouped = Array.from(
    entries.reduce((map, e) => {
      const list = map.get(e.tag) ?? [];
      list.push(e);
      map.set(e.tag, list);
      return map;
    }, new Map<string, typeof entries>()),
  )
    .map(([tag, taps]) => {
      const sorted = [...taps].sort((a, b) => a.at.localeCompare(b.at));
      return { tag, taps: sorted, last: sorted[sorted.length - 1].at };
    })
    .sort((a, b) => b.last.localeCompare(a.last));

  return (
    <div className="glass-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="text-[11px] font-medium uppercase leading-[1.15] tracking-wider text-muted-foreground/70">
          Mood
        </p>
      </div>
      <div className="px-4 pb-4">
        <p className="mb-3 text-[12px] text-muted-foreground">How are you feeling right now?</p>

        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground/70" />
          </div>
        ) : options.length === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">
            Mood tags aren't set up yet.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {options.map((o) => {
                const count = counts[o.value] ?? 0;
                const active = count > 0;
                const tone = getMoodTagTone(o.value);
                const isBusy = busy === o.value;
                const isBumping = bumped === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => void addTap(o.value)}
                    disabled={busy !== null}
                    aria-pressed={active}
                    aria-label={
                      active
                        ? `${o.label}, tapped ${count} time${count === 1 ? "" : "s"}, tap again to add intensity`
                        : `${o.label}, tap to log, tap again for intensity`
                    }
                    className={cn(
                      "inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-[0.93] disabled:opacity-60",
                      active
                        ? TONE_CHIP_SELECTED[tone]
                        : "border-border/40 bg-background/40 text-foreground/80 hover:border-primary/30",
                    )}
                  >
                    {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    <span>{o.label}</span>
                    {count > 0 ? (
                      <span
                        className={cn(
                          "ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums transition-transform duration-200",
                          TONE_BADGE[tone],
                          isBumping ? "scale-150" : "scale-100",
                        )}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10.5px] text-muted-foreground/70">
              {entries.length === 0
                ? "Tap a mood, tap again to add intensity."
                : "Tap again to add intensity."}
            </p>
          </>
        )}

        {variant === "home" ? (
          <div className="mt-4 flex items-center gap-2 border-t border-border/30 pt-4">
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-border/40 bg-foreground/5 px-3 text-[12px] font-semibold text-foreground transition active:scale-[0.97] hover:bg-foreground/10"
            >
              Reflection
            </button>
            {noteTone ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                <span className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT[noteTone])} />
                <span className={TONE_TEXT[noteTone]}>note · {noteTone}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        {variant === "home" && !reflection.loading ? (
          <ReflectionTimeline
            text={reflection.text}
            className="mt-3 border-t border-border/30 pt-3"
          />
        ) : null}

        {variant === "progress" && grouped.length > 0 ? (
          <div className="mt-3 border-t border-border/30 pt-3">
            <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
              Today's mood
            </p>
            <ul className="space-y-1">
              {grouped.map(({ tag, taps, last }) => {
                const label = labelByValue.get(tag) ?? tag;
                const tone = getMoodTagTone(tag);
                const isOpen = expandedTag === tag;
                return (
                  <li key={tag} className="rounded-lg border border-border/30 bg-foreground/5">
                    <button
                      type="button"
                      onClick={() => setExpandedTag(isOpen ? null : tag)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
                    >
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          TONE_CHIP_SELECTED[tone],
                        )}
                      >
                        {label}
                      </span>
                      <span className="text-[11px] tabular-nums text-foreground/70">
                        ×{taps.length}
                      </span>
                      <span className="ml-auto text-[11px] tabular-nums text-muted-foreground/80">
                        last {fmtTime(last)}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 text-muted-foreground transition-transform",
                          isOpen ? "rotate-180" : "",
                        )}
                      />
                    </button>
                    {isOpen ? (
                      <ul className="space-y-1 border-t border-border/20 px-2.5 py-2">
                        {taps.map((e) => {
                          const isDeleting = busy === e.at;
                          return (
                            <li key={e.at} className="flex items-center justify-between gap-2">
                              <span className="text-[11px] tabular-nums text-foreground/80">
                                {fmtTime(e.at)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Delete ${label} at ${fmtTime(e.at)}`}
                                onClick={() => void removeTap(e.at)}
                                disabled={busy !== null}
                                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {variant === "home" ? (
          <QuestionPopup
            open={noteOpen}
            onOpenChange={setNoteOpen}
            title="Reflection"
            kind="long_text"
            initialValue=""
            onSave={saveNote}
            saveLabel="Add note"
          />
        ) : null}
      </div>
      <DayToneRow mode="tally" counts={headerTally} />
    </div>
  );
}
