/**
 * Shared "day tone" footer used by all four Progress cards (Hydration,
 * Nutrition, Activity, Mood) so they read symmetrically.
 *
 * Two modes:
 * - "derived": a single tone is highlighted (or all dimmed when null).
 *   Used by Hydration / Nutrition / Activity — tone comes from the
 *   analytics pipeline.
 * - "tally":   each pill shows a count; pills with count > 0 are
 *   highlighted. Used by Mood — counts come from tapped mood tags
 *   (+ the reflection note tone on the home variant).
 */
import { cn } from "@/lib/utils";

type Tone = "good" | "okay" | "bad";
type Category = "hydration" | "nutrition" | "activity";

const TONE_STYLES: Record<Tone, string> = {
  good: "border-emerald-400/50 bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400/30",
  okay: "border-amber-400/50 bg-amber-400/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/30",
  bad: "border-rose-400/50 bg-rose-400/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400/30",
};

const TONE_LABEL: Record<Tone, string> = {
  good: "Good",
  okay: "Okay",
  bad: "Bad",
};

const DIM = "border-border/40 bg-background/40 text-foreground/40";

const CATEGORY_DESCRIPTORS: Record<Category, Record<Tone, string>> = {
  hydration: { good: "Drank plenty", okay: "Could've had more", bad: "Barely any" },
  nutrition: { good: "On target", okay: "Off target", bad: "Way off" },
  activity: { good: "Extra activity", okay: "Normal activity", bad: "No activity" },
};

type Props =
  | { mode: "derived"; value: Tone | null; category: Category; caption?: string }
  | { mode: "tally"; counts: Record<Tone, number>; caption?: string };

export function DayToneRow(props: Props) {
  const caption = props.caption ?? "Auto from your logs";

  if (props.mode === "derived") {
    const descriptors = CATEGORY_DESCRIPTORS[props.category];
    return (
      <div className="space-y-1.5 border-t border-border/30 px-4 py-3">
        <div className="flex gap-2">
          {(["good", "okay", "bad"] as const).map((tone) => {
            const active = props.value === tone;
            return (
              <span
                key={tone}
                className={cn(
                  "flex-1 rounded-xl border px-2 py-2 text-center transition",
                  active
                    ? TONE_STYLES[tone]
                    : "border-border/30 bg-transparent text-muted-foreground",
                )}
              >
                <span className="block text-xs font-semibold">{TONE_LABEL[tone]}</span>
                <span
                  className={cn(
                    "mt-0.5 block text-[10px] leading-tight",
                    active ? "opacity-80" : "opacity-50",
                  )}
                >
                  {descriptors[tone]}
                </span>
              </span>
            );
          })}
        </div>
        <p className="text-[10px] leading-snug text-muted-foreground/70">
          {caption}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5 border-t border-border/30 px-4 py-3">
      <div className="grid grid-cols-3 gap-1.5">
        {(["good", "okay", "bad"] as const).map((tone) => {
          const active = props.counts[tone] > 0;
          const count = props.counts[tone];
          return (
            <span
              key={tone}
              className={cn(
                "rounded-xl border px-2 py-1.5 text-center text-[12px] font-semibold tabular-nums transition",
                active ? TONE_STYLES[tone] : DIM,
              )}
            >
              {count} {TONE_LABEL[tone]}
            </span>
          );
        })}
      </div>
      <p className="text-[10px] leading-snug text-muted-foreground/70">
        {caption}
      </p>
    </div>
  );
}