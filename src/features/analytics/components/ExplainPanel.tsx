import type { ReactNode } from "react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";

/**
 * Strip raw UUID id mentions that the AI summarizer sometimes leaks into
 * user-facing prose (e.g. "(id: 9671d316-c59c-4698-9fce-f6702d430d23)").
 * Keeps the rest of the sentence intact and collapses orphan punctuation.
 */
const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
function stripIds(text: string | null | undefined): string {
  if (!text) return "";
  return text
    // (id: <uuid>) or [id: <uuid>] — drop the whole bracketed mention
    .replace(new RegExp(`\\s*[\\(\\[]\\s*id[:=]?\\s*${UUID_RE}\\s*[\\)\\]]`, "gi"), "")
    // " id: <uuid>" / " id=<uuid>" — drop the token
    .replace(new RegExp(`\\s*\\bid[:=]\\s*${UUID_RE}\\b`, "gi"), "")
    // Bare standalone UUIDs
    .replace(new RegExp(`\\b${UUID_RE}\\b`, "gi"), "")
    // Tidy up orphan punctuation & double spaces
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\[\s*\]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
import {
  extractEvidencePoints,
  extractWhyItMatters,
  formatDayName,
  formatInsightDate,
} from "../insightView";
import { prettyKey } from "../curate";

interface Props {
  /** Primary content: the written explanation + recommendation. */
  insight?: AnalyticsInsight | null;
  /** Result row(s) whose computation produced the insight. Drives provenance. */
  result?: AnalyticsResultRow | null;
  results?: AnalyticsResultRow[] | null;
  /** Optional eyebrow label (e.g. "Reflection trend"). */
  label?: string;
  /**
   * Optional lead content rendered inline at the start of the same paragraph
   * as the body — used for quant evidence (e.g. "You averaged 152 kcal…") so
   * the popover reads as one continuous paragraph.
   */
  lead?: ReactNode;
  /**
   * Honest "nothing to say yet" sentence rendered ONLY when there is no
   * insight body, no synthesised body, no quant lead, and no evidence quotes.
   * Keeps the panel useful without leaking developer copy.
   */
  emptyState?: string | null;
}

/**
 * Single shared explainability surface for /analytics.
 * Renders: Explanation → Evidence quotes → Why it matters → How this was computed.
 * Reads from `analytics_insights` (explanation) and `analytics_results` (provenance).
 * Never invents prose.
 */
export function ExplainPanel({ insight, result, results, label, lead, emptyState }: Props) {
  const provenanceRows = (results ?? []).concat(result ? [result] : []);
  const points = insight ? extractEvidencePoints(insight.evidence_json) : [];
  const why = insight ? extractWhyItMatters(insight) : null;
  const rawBody = stripIds(insight?.body ?? insight?.summary ?? null);
  const body = rawBody || synthesiseResultBody(result);
  const dateLabel = insight
    ? formatInsightDate(insight.window_end ?? insight.created_at)
    : result
      ? formatInsightDate(result.window_end ?? result.computed_at)
      : "";

  const provenance = buildProvenanceSentence(insight ?? null, provenanceRows);

  // Nothing meaningful to show — no body, no lead, no evidence quotes.
  // Fall back to the caller-supplied honest empty-state sentence so the
  // chevron never opens an empty box; if even that is missing, render nothing.
  if (!body && !lead && points.length === 0) {
    if (!emptyState) return null;
    return (
      <div className="rounded-xl border border-border/30 bg-card/60 p-3.5 backdrop-blur-md">
        {label ? (
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              {label}
            </span>
            {dateLabel ? (
              <span className="text-[10px] text-muted-foreground">{dateLabel}</span>
            ) : null}
          </div>
        ) : null}
        <p className="text-[12px] leading-relaxed text-muted-foreground">{emptyState}</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border/30 bg-card/60 p-3.5 backdrop-blur-md">
      {label ? (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            {label}
          </span>
          {dateLabel ? (
            <span className="text-[10px] text-muted-foreground">{dateLabel}</span>
          ) : null}
        </div>
      ) : null}

      {/* One flowing paragraph: body + why + provenance */}
      {body ? (
        <p className="text-[12px] leading-relaxed text-foreground/90">
          {lead ? <>{lead} </> : null}
          {body}
          {why ? (
            <>
              {" "}
              <span className="font-medium text-foreground/80">Why this matters:</span>{" "}
              <span className="text-muted-foreground">{stripIds(why)}</span>
            </>
          ) : null}
          {provenance ? (
            <>
              {" "}
              <span className="text-muted-foreground">{provenance}</span>
            </>
          ) : null}
        </p>
      ) : lead ? (
        <p className="text-[12px] leading-relaxed text-foreground/90">
          {lead}
          {provenance ? (
            <>
              {" "}
              <span className="text-muted-foreground">{provenance}</span>
            </>
          ) : null}
        </p>
      ) : null}

      {/* Evidence quotes */}
      {points.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-l-2 border-primary/30 pl-3">
          {points.slice(0, 3).map((p, i) => (
            <p key={i} className="text-[11px] leading-relaxed text-muted-foreground">
              {p.date ? (
                <span className="font-medium text-foreground/80">
                  On {formatDayName(p.date)}, you said:{" "}
                </span>
              ) : null}
              <span className="italic">"{stripIds(p.snippet)}"</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function buildProvenanceSentence(
  insight: AnalyticsInsight | null,
  rows: AnalyticsResultRow[],
): string {
  const parts: string[] = [];

  const win = describeWindow(insight, rows);
  if (win) parts.push(win.replace(/\.$/, ""));

  const sample = sumSample(rows);
  const obsCount = insight?.source_observation_ids?.length ?? 0;
  if (sample > 0) {
    parts.push(`based on ${sample} log${sample === 1 ? "" : "s"}`);
  } else if (obsCount > 0) {
    parts.push(`based on ${obsCount} observation${obsCount === 1 ? "" : "s"}`);
  }

  const signals = uniq(rows.map((r) => formatSignal(r)).filter(Boolean) as string[]);
  if (signals.length) parts.push(`signal ${signals.join(", ")}`);

  const strengths = rows.map((r) => r.strength).filter((v): v is number => typeof v === "number");
  if (strengths.length) {
    const max = Math.max(...strengths.map((v) => Math.abs(v)));
    parts.push(`strength ${strengthWord(max)} (${max.toFixed(2)})`);
  }

  if (!parts.length) return "";
  const sentence = parts.join(" · ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
}

function describeWindow(
  insight: AnalyticsInsight | null,
  rows: AnalyticsResultRow[],
): string | null {
  const start = insight?.window_start ?? rows.find((r) => r.window_start)?.window_start ?? null;
  const end = insight?.window_end ?? rows.find((r) => r.window_end)?.window_end ?? null;
  if (!start && !end) return null;
  if (start && end && start !== end) {
    return `Window: ${formatInsightDate(start)} → ${formatInsightDate(end)}.`;
  }
  return `Window: ${formatInsightDate(end ?? start ?? "")}.`;
}

function sumSample(rows: AnalyticsResultRow[]): number {
  return rows.reduce((acc, r) => acc + (r.sample_count ?? 0), 0);
}

function formatSignal(r: AnalyticsResultRow): string | null {
  const t = r.result_type;
  const s = r.signal_type;
  if (!t && !s) return null;
  if (t && s) return `${t} of ${s.replace(/_/g, " ")}`;
  return (t ?? s ?? "").replace(/_/g, " ");
}

function strengthWord(v: number): string {
  if (v >= 0.7) return "strong";
  if (v >= 0.4) return "moderate";
  if (v >= 0.2) return "weak";
  return "very weak";
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

/**
 * Build a one-line explanation from a result row (trend, classification, or
 * relationship) when no written insight exists yet. Keeps the popover useful
 * instead of leaking developer copy.
 */
function synthesiseResultBody(result: AnalyticsResultRow | null | undefined): string {
  if (!result) return "";
  const n = result.sample_count ?? 0;
  const label = prettyKey(result.analytics_key);

  if (result.result_type === "trend") {
    return synthesiseTrend(result, label, n);
  }
  if (result.result_type === "classification") {
    const tag = result.classification_label ?? result.value_text ?? null;
    if (tag) return `Your latest answer placed ${label} at "${tag}".`;
    return `Your latest answer placed ${label}.`;
  }
  if (result.result_type === "relationship") {
    const other =
      (result.related_analytics_key && prettyKey(result.related_analytics_key)) ||
      (result.related_canonical_key && prettyKey(result.related_canonical_key)) ||
      "another signal";
    const strength = typeof result.strength === "number" ? result.strength.toFixed(2) : null;
    const days = n > 0 ? `${n} shared day${n === 1 ? "" : "s"}` : "shared days";
    return strength
      ? `${label} and ${other} appeared together across ${days} (r ${strength}).`
      : `${label} and ${other} appeared together across ${days}.`;
  }
  if (n >= 1 && n < 3) {
    return `Only ${n} entr${n === 1 ? "y" : "ies"} logged so far — keep logging to unlock a written explanation.`;
  }
  return "";
}

function synthesiseTrend(
  result: AnalyticsResultRow,
  label: string,
  fallbackN: number,
): string {
  const vj = (result.value_json ?? {}) as { mean?: number; slope?: number; n?: number };
  const n = typeof vj.n === "number" ? vj.n : fallbackN;
  if (n < 1) return "";
  const slope = typeof vj.slope === "number" ? Math.abs(vj.slope) : 0;
  const mean = typeof vj.mean === "number" ? vj.mean.toFixed(2) : null;
  const dir = result.direction;
  const isFlat = !dir || dir === "flat" || slope < 0.05;
  if (isFlat) {
    return mean
      ? `${label} stayed steady across ${n} entries (avg ${mean}).`
      : `${label} stayed steady across ${n} entries.`;
  }
  return mean
    ? `${label} trended ${dir} across ${n} entries (avg ${mean}).`
    : `${label} trended ${dir} across ${n} entries.`;
}