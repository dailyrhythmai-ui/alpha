import { Brain } from "lucide-react";
import type { ProgressSection } from "../grouping";
import type { JsonValue } from "@/shared/types/questions";
import { SECTION_ICONS, sectionDone } from "../completion";

interface CompletionBarProps {
  sections: ProgressSection[];
  answers: Record<string, JsonValue>;
}

/**
 * Foundation-style "Today" completion bar — one segment per section.
 */
export function CompletionBar({ sections, answers }: CompletionBarProps) {
  if (sections.length === 0) return null;
  const done = sections.filter((s) => sectionDone(s, answers)).length;
  const total = sections.length;
  const allDone = done === total;

  return (
    <div className="glass-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
          {allDone ? "All done for today ✓" : `${done} of ${total} complete`}
        </p>
        <p className="text-[11px] font-semibold tabular-nums text-muted-foreground/70">
          {done}/{total}
        </p>
      </div>
      <div className="flex select-none gap-1.5">
        {sections.map((s) => {
          const isDone = sectionDone(s, answers);
          const Icon = SECTION_ICONS[s.section] ?? Brain;
          return (
            <div key={s.section} className="flex flex-1 flex-col items-center gap-1.5 py-1">
              <div
                className={`h-2 w-full overflow-hidden rounded-full transition-colors ${
                  isDone ? "bg-primary" : "bg-muted"
                }`}
              />
              <Icon
                className={`h-3.5 w-3.5 transition-colors ${
                  isDone ? "text-primary" : "text-muted-foreground/40"
                }`}
              />
              <span
                className={`whitespace-nowrap text-[9px] font-medium transition-colors ${
                  isDone ? "text-primary" : "text-muted-foreground/40"
                }`}
              >
                {s.section}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          <div className="h-2 w-2 rounded-full bg-primary" />
          <span className="text-[9px] text-muted-foreground/70">Done</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-2 w-2 rounded-full bg-muted" />
          <span className="text-[9px] text-muted-foreground/70">Pending</span>
        </div>
      </div>
    </div>
  );
}
