import type { AnalyticsResultRow } from "../types";

export function EngagementCard({
  row,
  windowDays,
}: {
  row: AnalyticsResultRow;
  windowDays: number;
}) {
  const v = row.value_json ?? {};
  const days = typeof v.days_logged === "number" ? v.days_logged : 0;
  const window = typeof v.window_days === "number" ? v.window_days : windowDays;
  const rate =
    typeof v.completion_rate === "number" ? v.completion_rate : days / Math.max(1, window);
  const pct = Math.round(rate * 100);

  return (
    <article className="rounded-2xl border border-border/40 bg-card/60 p-5 backdrop-blur-xl">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Engagement
      </h3>
      <div className="mt-3 flex items-end justify-between gap-4">
        <div>
          <p className="text-3xl font-semibold tabular-nums text-foreground">
            {days}
            <span className="ml-1 text-base font-medium text-muted-foreground">
              / {window} days
            </span>
          </p>
          <p className="text-xs text-muted-foreground">days you logged something</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{pct}%</p>
          <p className="text-[11px] text-muted-foreground">completion</p>
        </div>
      </div>
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
        <div
          className="h-full rounded-full bg-primary/80"
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </article>
  );
}
