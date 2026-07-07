import { cn } from "@/lib/utils";
import { getFeelingMeta, type FeelingTone } from "./questionMeta";
import type { QuestionOption } from "@/shared/types/questions";

interface FeelingPickerProps {
  questionKey: string;
  options: QuestionOption[];
  value: string | null;
  onChange: (next: string | null) => void;
}

const TONE_STYLES: Record<FeelingTone, { selected: string; dot: string }> = {
  good: {
    selected:
      "border-emerald-400/50 bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400/30",
    dot: "bg-emerald-400",
  },
  okay: {
    selected:
      "border-amber-400/50 bg-amber-400/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/30",
    dot: "bg-amber-400",
  },
  bad: {
    selected:
      "border-rose-400/50 bg-rose-400/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400/30",
    dot: "bg-rose-400",
  },
  neutral: {
    selected: "border-primary/30 bg-primary/15 text-primary ring-1 ring-primary/20",
    dot: "bg-primary",
  },
};

export function FeelingPicker({ questionKey, options, value, onChange }: FeelingPickerProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((o) => {
        const meta = getFeelingMeta(questionKey, o.value);
        const selected = value === o.value;
        const tone = TONE_STYLES[meta.tone];
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? null : o.value)}
            className={cn(
              "flex h-full min-h-[96px] w-full flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-4 text-center transition-all active:scale-[0.97]",
              selected
                ? tone.selected
                : "border-border/40 bg-background/40 text-foreground/80 hover:border-primary/30",
            )}
          >
            <span className="text-sm font-semibold">{meta.label ?? o.label}</span>
            {meta.descriptor ? (
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {meta.descriptor}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
