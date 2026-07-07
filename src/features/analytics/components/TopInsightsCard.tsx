import type { AnalyticsInsight } from "../types";
import { sanitizeInsightText } from "../insightView";

const dotBySeverity: Record<string, string> = {
  positive: "bg-emerald-500",
  neutral: "bg-muted-foreground/40",
  warning: "bg-amber-500",
  alert: "bg-rose-500",
};

export function TopInsightsCard({ insights }: { insights: AnalyticsInsight[] }) {
  if (insights.length === 0) return null;
  return (
    <article className="rounded-2xl border border-border/40 bg-card/60 p-5 backdrop-blur-xl">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Top insights
      </h3>
      <ul className="mt-3 space-y-3">
        {insights.map((insight) => {
          const dot = dotBySeverity[insight.severity] ?? dotBySeverity.neutral;
          return (
            <li key={insight.id} className="flex items-start gap-3">
              <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${dot}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-foreground">
                  {sanitizeInsightText(insight.title)}
                </p>
                {insight.summary ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {sanitizeInsightText(insight.summary)}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
