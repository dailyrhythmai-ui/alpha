import { cn } from "@/lib/utils";

export interface StatusBucket {
  key: string;
  count: number;
  color: string;
}

interface Props {
  buckets: StatusBucket[];
  total: number;
  className?: string;
}

/**
 * Foundation-style mini distribution bar shown at the bottom of a home card.
 * Renders a thin coloured stacked bar + "N logs" label.
 */
export function StatusSummary({ buckets, total, className }: Props) {
  if (!total) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <div className="h-1 flex-1 rounded-full bg-white/5" />
        <span className="text-[9px] text-muted-foreground/50">no logs</span>
      </div>
    );
  }
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/5 flex">
        {buckets
          .filter((b) => b.count > 0)
          .map((b) => (
            <span
              key={b.key}
              style={{ width: `${(b.count / total) * 100}%`, background: b.color }}
              className="h-full"
            />
          ))}
      </div>
      <span className="text-[9px] text-muted-foreground/60 tabular-nums">
        {total} log{total === 1 ? "" : "s"}
      </span>
    </div>
  );
}
