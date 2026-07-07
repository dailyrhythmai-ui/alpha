import type { AnalyticsObservationsSummary } from "../types";

export function ObservationsSummaryCard({
  summary,
  windowDays,
}: {
  summary: AnalyticsObservationsSummary;
  windowDays: number;
}) {
  const signals = Object.entries(summary.by_signal).sort((a, b) => b[1] - a[1]);
  return (
    <article className="rounded-2xl border border-border/40 bg-card/60 p-5 backdrop-blur-xl">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Activity ({windowDays}d)
      </h3>
      <p className="mt-2 text-3xl font-semibold text-foreground">{summary.total}</p>
      <p className="text-xs text-muted-foreground">
        signals across {summary.days_covered} day{summary.days_covered === 1 ? "" : "s"}
      </p>
      {signals.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {signals.map(([sig, count]) => (
            <li
              key={sig}
              className="rounded-full border border-border/40 bg-muted/60 px-2.5 py-1 text-[11px] text-muted-foreground"
            >
              {sig.replace(/_/g, " ")} · {count}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
