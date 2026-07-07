import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import {
  extractEvidencePoints,
  extractWhyItMatters,
  formatDayName,
  formatInsightDate,
  insightTypeMeta,
  sanitizeInsightText,
  severityToken,
} from "../insightView";
import { resultsForInsight } from "../insightLinks";

interface Props {
  insight: AnalyticsInsight;
  featured?: boolean;
  /** Optional full result rows so the card can show real provenance. */
  results?: AnalyticsResultRow[];
}

export function InsightCard({ insight, featured = false, results }: Props) {
  const type = insightTypeMeta(insight.insight_type);
  const sev = severityToken(insight.severity);
  const dateLabel = formatInsightDate(insight.window_end ?? insight.created_at);
  const points = extractEvidencePoints(insight.evidence_json).map((p) => ({
    ...p,
    snippet: sanitizeInsightText(p.snippet),
  }));
  const cleanTitle = sanitizeInsightText(insight.title);
  const cleanBody = sanitizeInsightText(insight.body);
  const cleanSummary = sanitizeInsightText(insight.summary);
  const lead = cleanBody || cleanTitle;
  const interpretation =
    cleanSummary && cleanSummary !== lead && cleanSummary !== cleanTitle ? cleanSummary : null;
  const why = sanitizeInsightText(extractWhyItMatters(insight));
  const obsCount = insight.source_observation_ids?.length ?? 0;
  const resCount = insight.source_result_ids?.length ?? 0;
  const hasCounts = obsCount + resCount > 0;
  const domain = insight.source_domain ?? null;
  const related = insight.related_source_domain ?? null;
  const sourceRows = resultsForInsight(insight, results ?? null);
  const computedLines = buildHowComputed(insight, sourceRows);

  return (
    <article className="glass-card rounded-2xl border border-border/40 bg-card/60 p-5 backdrop-blur-xl">
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span aria-hidden>{type.emoji}</span>
          <span>{type.label}</span>
          {featured ? (
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-primary">
              Latest
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {insight.severity ? (
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${sev.badge}`}
            >
              {insight.severity}
            </span>
          ) : (
            <span className={`mt-1 h-2 w-2 rounded-full ${sev.dot}`} aria-hidden />
          )}
          {dateLabel ? (
            <span className="text-[10px] text-muted-foreground">{dateLabel}</span>
          ) : null}
        </div>
      </header>

      {/* Lead line */}
      {lead ? (
        <p className="mt-3 text-sm font-medium leading-snug text-foreground">{lead}</p>
      ) : null}

      {/* Evidence */}
      {points.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-l-2 border-primary/30 pl-3">
          {points.slice(0, 3).map((p, i) => (
            <p key={i} className="text-xs leading-relaxed text-muted-foreground">
              {p.date ? (
                <span className="font-medium text-foreground/80">
                  On {formatDayName(p.date)}, you said:{" "}
                </span>
              ) : null}
              <span className="italic">"{p.snippet}"</span>
            </p>
          ))}
        </div>
      ) : hasCounts ? (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-border/40 bg-muted/30 px-2.5 py-1 text-[10px] text-muted-foreground">
          Based on
          {obsCount > 0 ? (
            <span className="font-medium text-foreground/80">{obsCount} observations</span>
          ) : null}
          {obsCount > 0 && resCount > 0 ? <span>·</span> : null}
          {resCount > 0 ? (
            <span className="font-medium text-foreground/80">{resCount} results</span>
          ) : null}
        </p>
      ) : null}

      {/* Interpretation */}
      {interpretation ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{interpretation}</p>
      ) : null}

      {/* Why it matters footer */}
      {why ? (
        <p className="mt-3 border-t border-border/40 pt-2 text-[11px] text-muted-foreground/80">
          <span className="font-medium text-foreground/80">Why this matters:</span> {why}
        </p>
      ) : null}

      {/* Domain + day_part footer chips */}
      {domain || insight.day_part ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground/70">
          {domain ? (
            <span className="rounded-full bg-muted/60 px-2 py-0.5">
              {domain}
              {related ? ` · ${related}` : ""}
            </span>
          ) : null}
          {insight.day_part ? (
            <span className="rounded-full bg-muted/60 px-2 py-0.5">{insight.day_part}</span>
          ) : null}
        </div>
      ) : null}

      {/* How this was computed */}
      {computedLines.length > 0 ? (
        <details className="mt-3 border-t border-border/30 pt-2">
          <summary className="cursor-pointer text-[10px] font-medium uppercase tracking-wider text-muted-foreground/80 hover:text-foreground">
            How this was computed
          </summary>
          <ul className="mt-2 space-y-1">
            {computedLines.map((l, i) => (
              <li key={i} className="text-[10.5px] leading-relaxed text-muted-foreground">
                {l}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}

function buildHowComputed(insight: AnalyticsInsight, rows: AnalyticsResultRow[]): string[] {
  const lines: string[] = [];
  const start = insight.window_start ?? rows[0]?.window_start ?? null;
  const end = insight.window_end ?? rows[0]?.window_end ?? null;
  if (start || end) {
    lines.push(
      start && end && start !== end
        ? `Window: ${formatInsightDate(start)} → ${formatInsightDate(end)}.`
        : `Window: ${formatInsightDate(end ?? start ?? "")}.`,
    );
  }
  const sample = rows.reduce((acc, r) => acc + (r.sample_count ?? 0), 0);
  const obs = insight.source_observation_ids?.length ?? 0;
  if (sample > 0) lines.push(`Based on ${sample} log${sample === 1 ? "" : "s"}.`);
  else if (obs > 0) lines.push(`Based on ${obs} observation${obs === 1 ? "" : "s"}.`);
  const signals = Array.from(
    new Set(
      rows
        .map((r) => {
          const t = r.result_type;
          const s = r.signal_type;
          if (!t && !s) return null;
          if (t && s) return `${t} of ${s.replace(/_/g, " ")}`;
          return (t ?? s ?? "").replace(/_/g, " ");
        })
        .filter((v): v is string => Boolean(v)),
    ),
  );
  if (signals.length) lines.push(`Signal: ${signals.join(", ")}.`);
  const strengths = rows
    .map((r) => r.strength)
    .filter((v): v is number => typeof v === "number");
  if (strengths.length) {
    const max = Math.max(...strengths.map((v) => Math.abs(v)));
    const word = max >= 0.7 ? "strong" : max >= 0.4 ? "moderate" : max >= 0.2 ? "weak" : "very weak";
    lines.push(`Strength: ${word} (${max.toFixed(2)}).`);
  }
  return lines;
}
