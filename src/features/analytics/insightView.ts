import type { AnalyticsInsight } from "./types";

export type EvidencePoint = { date?: string; snippet: string };

/**
 * Strip raw UUIDs (and the empty parens/brackets / orphan punctuation left
 * behind) from user-facing insight text. Provenance is preserved structurally
 * in `source_*_ids` — the LLM should never leak IDs into prose, but when it
 * does we clean them here at the render seam.
 */
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export function sanitizeInsightText(text: string | null | undefined): string {
  if (!text) return "";
  let out = text.replace(UUID_RE, "");
  // Remove now-empty () or [] (possibly with whitespace inside)
  out = out.replace(/\(\s*[,;:\-]?\s*\)/g, "");
  out = out.replace(/\[\s*[,;:\-]?\s*\]/g, "");
  // Collapse stray space before punctuation
  out = out.replace(/\s+([,.;:!?])/g, "$1");
  // Collapse multiple spaces
  out = out.replace(/[ \t]{2,}/g, " ");
  return out.trim();
}

export function formatInsightDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    const d = new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  } catch {
    return iso;
  }
}

export function formatDayName(iso: string | undefined): string {
  if (!iso) return "";
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" });
  } catch {
    return iso;
  }
}

const TYPE_META: Record<string, { emoji: string; label: string }> = {
  discovery: { emoji: "🔍", label: "Discovery" },
  weekly: { emoji: "📊", label: "Weekly" },
  daily: { emoji: "📝", label: "Daily" },
  pattern: { emoji: "✨", label: "Pattern" },
  trend: { emoji: "📈", label: "Trend" },
  relationship: { emoji: "🔗", label: "Relationship" },
  frequency: { emoji: "🔁", label: "Frequency" },
  distribution: { emoji: "🎯", label: "Distribution" },
};

export function insightTypeMeta(type: string | null | undefined) {
  if (!type) return { emoji: "💡", label: "Insight" };
  return TYPE_META[type] ?? { emoji: "💡", label: type.replace(/_/g, " ") };
}

export function extractEvidencePoints(evidence: unknown): EvidencePoint[] {
  if (!evidence || typeof evidence !== "object") return [];
  const ev = evidence as Record<string, unknown>;
  const candidates = [ev.points, ev.evidence, ev.snippets, ev.examples];
  for (const c of candidates) {
    if (!Array.isArray(c)) continue;
    const out: EvidencePoint[] = [];
    for (const item of c) {
      if (typeof item === "string") {
        out.push({ snippet: item });
      } else if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        const snippet =
          (typeof o.verbatim_snippet === "string" && o.verbatim_snippet) ||
          (typeof o.snippet === "string" && o.snippet) ||
          (typeof o.text === "string" && o.text) ||
          (typeof o.value === "string" && o.value) ||
          "";
        if (!snippet) continue;
        const date =
          (typeof o.date === "string" && o.date) ||
          (typeof o.log_date === "string" && o.log_date) ||
          undefined;
        out.push({ date, snippet });
      }
    }
    if (out.length) return out;
  }
  return [];
}

export function extractWhyItMatters(insight: AnalyticsInsight): string | null {
  const ev = insight.evidence_json as Record<string, unknown> | null | undefined;
  const meta = insight.metadata as Record<string, unknown> | null | undefined;
  const candidates = [ev?.why, ev?.why_it_matters, meta?.why, meta?.why_it_matters];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c;
  }
  return null;
}

export function severityToken(severity: string | null | undefined) {
  switch (severity) {
    case "positive":
      return { dot: "bg-success", badge: "bg-success/15 text-success border-success/30" };
    case "warning":
      return { dot: "bg-chart-4", badge: "bg-chart-4/15 text-chart-4 border-chart-4/30" };
    case "critical":
    case "alert":
      return {
        dot: "bg-destructive",
        badge: "bg-destructive/15 text-destructive border-destructive/30",
      };
    default:
      return {
        dot: "bg-muted-foreground/40",
        badge: "bg-muted/60 text-muted-foreground border-border/40",
      };
  }
}

export type InsightScope = "focus" | "daily" | "weekly";

/**
 * Map an insight's `insight_type` to one of the three user-facing scopes.
 * Returns null if it doesn't fit any scope (caller can decide where to put it).
 */
export function scopeOf(type: string | null | undefined): InsightScope | null {
  if (!type) return null;
  switch (type) {
    case "focused":
    case "ai_focused":
    case "discovery":
      return "focus";
    case "ai_daily":
    case "daily":
      return "daily";
    case "weekly":
    case "ai_weekly":
    case "pattern":
    case "trend":
      return "weekly";
    default:
      return null;
  }
}

/* ── Scope-based selectors (single source of truth for the insight tabs) ── */

export type DayPart = "morning" | "afternoon" | "evening";

/** Returns 'morning' (06–12), 'afternoon' (12–18), 'evening' (18–06). */
export function currentDayPart(d: Date = new Date()): DayPart {
  const h = d.getHours();
  if (h >= 6 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  return "evening";
}

function ymdLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/** Stable newest-first sort by window_end fallback created_at. */
function sortNewest(a: AnalyticsInsight, b: AnalyticsInsight) {
  return (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at);
}

/**
 * Focus tab — "what to do RIGHT NOW".
 * Today's `scope=focus` insights for the current `day_part` (morning /
 * afternoon / evening). Falls back to time-of-day from `created_at` for
 * older AI rows that pre-date the day_part fanout.
 */
export function focusInsights(
  insights: AnalyticsInsight[],
  now: Date = new Date(),
): AnalyticsInsight[] {
  const today = ymdLocal(now);
  const part = currentDayPart(now);
  return insights
    .filter((i) => scopeOf(i.insight_type) === "focus")
    .filter((i) => {
      const dp = (i as { day_part?: string | null }).day_part ?? null;
      const winMatch = (i.window_start ?? "").slice(0, 10) === today;
      if (dp) return winMatch && dp === part;
      if (!i.created_at) return false;
      const d = new Date(i.created_at);
      return ymdLocal(d) === today && currentDayPart(d) === part;
    })
    .sort(sortNewest);
}

/**
 * Daily tab — "today's summary".
 * Today's `scope=daily` insight(s) plus up to `supporting` of today's
 * top patterns / trends to back them up.
 */
export function dailyInsights(
  insights: AnalyticsInsight[],
  now: Date = new Date(),
  supporting = 3,
): AnalyticsInsight[] {
  const today = ymdLocal(now);
  const sameDay = (iso: string | null | undefined) =>
    Boolean(iso) && (iso ?? "").slice(0, 10) === today;

  const primary = insights
    .filter((i) => scopeOf(i.insight_type) === "daily")
    .filter((i) => sameDay(i.window_end) || sameDay(i.created_at))
    .sort(sortNewest);

  const seen = new Set(primary.map((i) => i.id));
  const supportingRows = insights
    .filter((i) => !seen.has(i.id))
    .filter((i) => i.insight_type === "pattern" || i.insight_type === "trend")
    .filter((i) => sameDay(i.created_at) || sameDay(i.window_end))
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0))
    .slice(0, Math.max(0, supporting));

  return [...primary, ...supportingRows];
}

/**
 * Weekly tab — "this week's summary".
 * Latest `scope=weekly` insight plus its supporting trend / relationship
 * rows from the same window.
 */
export function weeklyInsights(
  insights: AnalyticsInsight[],
  supporting = 4,
): AnalyticsInsight[] {
  // Primary is the AI-authored weekly recap only. Deterministic `weekly` rows
  // (correlations) move into the supporting bucket alongside trend/pattern/
  // relationship rows so they never hijack the hero slot.
  const aiWeekly = insights
    .filter((i) => i.insight_type === "ai_weekly")
    .sort(sortNewest);
  if (!aiWeekly.length) return [];

  const latest = aiWeekly[0];
  const windowEnd = latest.window_end ?? null;
  const primary = windowEnd
    ? aiWeekly.filter((i) => i.window_end === windowEnd)
    : aiWeekly.slice(0, 1);

  const seen = new Set(primary.map((i) => i.id));
  const supportingRows = insights
    .filter((i) => !seen.has(i.id))
    .filter((i) =>
      ["weekly", "trend", "relationship", "pattern"].includes(i.insight_type ?? ""),
    )
    .filter((i) => !windowEnd || (i.window_end ?? "") <= windowEnd)
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0))
    .slice(0, Math.max(0, supporting));

  return [...primary, ...supportingRows];
}

/**
 * History tab — "archive of previous weekly summaries".
 * Everything with `scope=weekly` from windows older than the latest one,
 * newest first. Caller can group by `window_end` for the UI.
 */
export function historyInsights(insights: AnalyticsInsight[]): AnalyticsInsight[] {
  const weekly = insights
    .filter((i) => scopeOf(i.insight_type) === "weekly")
    .sort(sortNewest);
  if (weekly.length <= 1) return [];
  const latestWindow = weekly[0].window_end ?? weekly[0].created_at;
  return weekly.filter((i) => (i.window_end ?? i.created_at) !== latestWindow);
}
