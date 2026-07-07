/**
 * Renders today's `prg_reflection_summary` as an ordered list of chunks,
 * each labelled with its source tag (which agent / `me` for UI mood-note)
 * and the HH:MM stamp emitted by `formatTaggedChunk`.
 *
 * Source is the same merged blob `useTodayReflection` already loads — we
 * just parse it client-side with `parseReflectionChunks` so there's no
 * extra round-trip.
 */
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { parseReflectionChunks } from "../lib/parse-reflection";

const TAG_LABEL: Record<string, string> = {
  me: "You",
  unknown: "Note",
  support_agent: "Aria",
  wellbeing_agent: "Ellen",
  wake_agent: "Wake",
  habit_agent: "Habits",
  meditation_agent: "medi",
};

const TAG_CHIP: Record<string, string> = {
  me: "border-primary/30 bg-primary/10 text-primary",
  unknown: "border-border/40 bg-foreground/5 text-foreground/70",
  support_agent: "border-violet-400/40 bg-violet-400/10 text-violet-700 dark:text-violet-300",
  wellbeing_agent: "border-emerald-400/40 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300",
  wake_agent: "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-300",
  habit_agent: "border-sky-400/40 bg-sky-400/10 text-sky-700 dark:text-sky-300",
  meditation_agent: "border-rose-400/40 bg-rose-400/10 text-rose-700 dark:text-rose-300",
};

function labelFor(tag: string): string {
  return TAG_LABEL[tag] ?? tag.replace(/_/g, " ");
}

function chipFor(tag: string): string {
  return TAG_CHIP[tag] ?? "border-border/40 bg-foreground/5 text-foreground/70";
}

export interface ReflectionTimelineProps {
  text: string | null | undefined;
  className?: string;
  emptyHint?: string;
}

export function ReflectionTimeline({ text, className, emptyHint }: ReflectionTimelineProps) {
  const chunks = useMemo(() => parseReflectionChunks(text), [text]);

  if (chunks.length === 0) {
    if (!emptyHint) return null;
    return (
      <p className={cn("text-[11px] text-muted-foreground/70", className)}>{emptyHint}</p>
    );
  }

  return (
    <div className={className}>
      <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
        Today's reflection
      </p>
      <ul className="space-y-1.5">
        {chunks.map((c, i) => (
          <li
            key={`${c.tag}-${c.time ?? "x"}-${i}`}
            className="rounded-lg border border-border/30 bg-foreground/5 px-2.5 py-2"
          >
            <div className="mb-1 flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize",
                  chipFor(c.tag),
                )}
              >
                {labelFor(c.tag)}
              </span>
              {c.time ? (
                <span className="text-[10.5px] tabular-nums text-muted-foreground/80">
                  {c.time}
                </span>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap break-words text-[12px] leading-snug text-foreground/85">
              {c.text}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}