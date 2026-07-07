import { Brain, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProgressSection } from "../grouping";
import type { JsonValue } from "@/shared/types/questions";
import { SECTION_ICONS, sectionDone, countDoneSections } from "../completion";

interface ProgressCompletionStripProps {
  sections: ProgressSection[];
  answers: Record<string, JsonValue>;
  onClick?: () => void;
  className?: string;
}

/**
 * Dark-glass variant of CompletionBar — designed to live inside a coloured
 * card (Home → SupportHomeCard) and prompt the user toward `/progress`.
 */
export function ProgressCompletionStrip({
  sections,
  answers,
  onClick,
  className,
}: ProgressCompletionStripProps) {
  if (sections.length === 0) return null;
  const { done, total } = countDoneSections(sections, answers);
  const allDone = done === total;

  const Body = (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
          {allDone ? "All done for today ✓" : "Today's log"}
        </p>
        <span className="flex items-center gap-1 text-[10px] font-semibold tabular-nums text-white/85">
          {done}/{total} done
          {onClick ? <ChevronRight className="h-3 w-3 text-white/60" aria-hidden /> : null}
        </span>
      </div>
      <div className="flex select-none gap-1">
        {sections.map((s) => {
          const isDone = sectionDone(s, answers);
          const Icon = SECTION_ICONS[s.section] ?? Brain;
          return (
            <div
              key={s.section}
              className="flex flex-1 flex-col items-center gap-1"
              title={s.section}
            >
              <div
                className={cn(
                  "h-1.5 w-full rounded-full transition-colors",
                  isDone ? "bg-white" : "bg-white/15",
                )}
              />
              <Icon
                className={cn("h-3 w-3 transition-colors", isDone ? "text-white" : "text-white/35")}
                aria-hidden
              />
            </div>
          );
        })}
      </div>
    </>
  );

  const wrapperClass = cn(
    "rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm",
    className,
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className={cn(wrapperClass, "block w-full text-left transition-colors hover:bg-white/10")}
        aria-label={
          allDone
            ? "Today's log complete, open progress"
            : `${done} of ${total} sections done, open progress`
        }
      >
        {Body}
      </button>
    );
  }

  return <div className={wrapperClass}>{Body}</div>;
}
