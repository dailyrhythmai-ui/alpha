// Scoring engine: maps an analytics_mappings rule + raw answer → ScoringResult.
// deno-lint-ignore-file no-explicit-any

import type { ClassificationBucket, MappingRow, ScoringResult } from "./types.ts";
import { clamp } from "./math.ts";

function unwrapAnswer(raw: unknown): unknown {
  if (raw === null || raw === undefined) return raw;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if ("value" in obj) return obj.value;
  }
  return raw;
}
function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function toBoolean(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (v === "true" || v === "yes" || v === 1) return true;
  if (v === "false" || v === "no" || v === 0) return false;
  return null;
}
function toTagArray(v: unknown): string[] | null {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string") as string[];
  if (typeof v === "string")
    return v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  return null;
}
// Aria appends utterances like:
//   "[aria 09:58] 23:00\n\n[aria 11:20] 22:00\n\n[aria 12:00] 07:42"
// Pull the last non-empty segment, strip a leading "[...] " prefix,
// then match HH:MM anywhere in what's left.
function extractTimeString(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const segments = raw.split(/\n\n+/).map((s) => s.trim()).filter(Boolean);
  const last = segments.length ? segments[segments.length - 1] : raw.trim();
  const stripped = last.replace(/^\[[^\]]*\]\s*/, "").trim();
  const m = stripped.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${m[2]}:${m[3] ?? "00"}`;
}
function ensureTime(s: string): string | null {
  return extractTimeString(s);
}
function parseHHMM(s: string): number | null {
  const t = extractTimeString(s);
  if (!t) return null;
  const [hh, mm] = t.split(":");
  return Number(hh) * 60 + Number(mm);
}
function minutesBetween(a: string, b: string): number | null {
  const ma = parseHHMM(a);
  const mb = parseHHMM(b);
  if (ma === null || mb === null) return null;
  return ma - mb;
}
function matchesBucket(num: number, b: ClassificationBucket): boolean {
  switch (b.operator) {
    case "<=":
      return typeof b.value === "number" && num <= b.value;
    case ">=":
      return typeof b.value === "number" && num >= b.value;
    case "<":
      return typeof b.value === "number" && num < b.value;
    case ">":
      return typeof b.value === "number" && num > b.value;
    case "==":
      return typeof b.value === "number" && num === b.value;
    case "between":
      return typeof b.min === "number" && typeof b.max === "number" && num >= b.min && num <= b.max;
    default:
      return false;
  }
}
function matchBucket(num: number, buckets: Record<string, ClassificationBucket>) {
  const entries = Object.entries(buckets).sort(([, a], [, b]) => (b.rank ?? 0) - (a.rank ?? 0));
  for (const [key, bucket] of entries) if (matchesBucket(num, bucket)) return { key, bucket };
  return null;
}

// Canonical good/okay/bad tone → classification triplet. Used by both
// `passthrough_category` (wellbeing derive) and `category_to_score`
// (prg_*_status) so wellness sub-cards on Analytics get classification
// chips even though they're not numeric-bucket classifications.
function toneToClassification(
  cat: string | null | undefined,
): { classification_key: string; classification_label: string; classification_rank: number } | null {
  if (typeof cat !== "string") return null;
  const v = cat.toLowerCase();
  if (v === "good") return { classification_key: "good", classification_label: "Good", classification_rank: 3 };
  if (v === "okay" || v === "ok") return { classification_key: "okay", classification_label: "Okay", classification_rank: 2 };
  if (v === "bad") return { classification_key: "bad", classification_label: "Bad", classification_rank: 1 };
  return null;
}

export interface ScoringOptions {
  metadata?: Record<string, unknown> | null;
}

export function applyScoring(
  mapping: MappingRow,
  rawAnswer: unknown,
  opts: ScoringOptions = {},
): ScoringResult {
  const cfg = mapping.scoring_config ?? {};
  const value = unwrapAnswer(rawAnswer);
  switch (mapping.scoring_method) {
    case "category_to_score": {
      const map = (cfg.map ?? {}) as Record<string, number>;
      if (typeof value !== "string") return { skip: true };
      const score = map[value];
      if (typeof score !== "number") return { category_value: value, evidence: { unmapped: true } };
      const normTo = cfg.normalize_to ?? 1;
      const max = Math.max(...Object.values(map));
      const normalized = max > 0 ? (score / max) * normTo : score;
      const tone = toneToClassification(value);
      return {
        numeric_value: score,
        normalized_value: normalized,
        category_value: value,
        evidence: { score, max },
        ...(tone ?? {}),
      };
    }
    case "numeric_normalize": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { skip: true };
      const min = cfg.min ?? 0;
      const max = cfg.max ?? 10;
      const normTo = cfg.normalize_to ?? 1;
      const span = max - min;
      const normalized = span > 0 ? ((num - min) / span) * normTo : 0;
      return {
        numeric_value: num,
        normalized_value: clamp(normalized, 0, normTo),
        evidence: { min, max },
      };
    }
    case "classification": {
      const num = Number(value);
      if (!Number.isFinite(num)) return { skip: true };
      const buckets = (cfg.classification ?? {}) as Record<string, ClassificationBucket>;
      const matched = matchBucket(num, buckets);
      const min = cfg.min ?? 0;
      const max = cfg.max ?? 10;
      const span = max - min;
      const normalized = span > 0 ? clamp((num - min) / span, 0, 1) : null;
      return {
        numeric_value: num,
        normalized_value: normalized,
        classification_key: matched?.key ?? null,
        classification_label: matched?.bucket.label ?? null,
        classification_rank: matched?.bucket.rank ?? null,
        evidence: { matched_key: matched?.key },
      };
    }
    case "boolean_presence": {
      const bool = toBoolean(value);
      if (bool === null) return { skip: true };
      return { boolean_value: bool, numeric_value: bool ? 1 : 0, normalized_value: bool ? 1 : 0 };
    }
    case "tag_count": {
      const tags = toTagArray(value);
      if (!tags) return { skip: true };
      return { tag_values: tags, numeric_value: tags.length, evidence: { tags } };
    }
    case "time_deviation": {
      if (typeof value !== "string") return { skip: true };
      const target = cfg.target_time;
      const tv = ensureTime(value);
      if (!tv) return { skip: true };
      if (typeof target !== "string") return { time_value: tv };
      const minutes = minutesBetween(value, target);
      if (minutes === null) return { skip: true };
      return {
        time_value: tv,
        numeric_value: minutes,
        evidence: { target, deviation_minutes: minutes },
      };
    }
    case "linear": {
      // One-per-day numeric (e.g. glasses today, minutes today).
      const num = toNumber(value);
      if (num === null) return { skip: true };
      const target = typeof cfg.target === "number" && cfg.target > 0 ? cfg.target : null;
      const normalized = target ? clamp(num / target, 0, 1) : null;
      return {
        numeric_value: num,
        normalized_value: normalized,
        evidence: { target, aggregation: "sum" },
      };
    }
    case "sum_per_day": {
      // Multi-row-per-day numeric (each agent_log row is one increment).
      // Daily rollup happens downstream via signal_type === "count".
      const num = toNumber(value);
      if (num === null) return { skip: true };
      const target = typeof cfg.target === "number" && cfg.target > 0 ? cfg.target : null;
      const normalized = target ? clamp(num / target, 0, 1) : null;
      return {
        numeric_value: num,
        normalized_value: normalized,
        evidence: { target, aggregation: "sum" },
      };
    }
    case "tag_tone_map": {
      const tags = toTagArray(value);
      if (!tags || !tags.length) return { skip: true };
      const toneMap = (cfg.tone_map ?? {}) as Record<string, string>;
      const counts: Record<string, number> = { good: 0, okay: 0, bad: 0 };
      const tones: string[] = [];
      for (const t of tags) {
        const tone = toneMap[t];
        if (!tone) continue;
        counts[tone] = (counts[tone] ?? 0) + 1;
        tones.push(tone);
      }
      const total = tones.length;
      if (!total) return { tag_values: tags, evidence: { unmapped: tags } };
      const majority = (["good", "okay", "bad"] as const).reduce(
        (best, k) => ((counts[k] ?? 0) > (counts[best] ?? 0) ? k : best),
        "okay" as "good" | "okay" | "bad",
      );
      const score = (counts.good - counts.bad) / total; // -1..1
      const normalized = clamp((score + 1) / 2, 0, 1);
      return {
        tag_values: tags,
        category_value: majority,
        numeric_value: score,
        normalized_value: normalized,
        evidence: { counts, total },
      };
    }
    case "ai_estimate_numeric": {
      // Reads metadata.ai_estimate[<field>] off the source log
      // (AI kcal estimate attached to prg_meal_text / prg_activity_text).
      const field = typeof cfg.field === "string" ? cfg.field : "kcal";
      const meta = opts.metadata ?? null;
      const est =
        meta && typeof meta === "object"
          ? ((meta as Record<string, unknown>).ai_estimate as
              | Record<string, unknown>
              | undefined)
          : undefined;
      const num = est ? toNumber((est as Record<string, unknown>)[field]) : null;
      if (num === null) return { skip: true };
      const target = typeof cfg.target === "number" && cfg.target > 0 ? cfg.target : null;
      const normalized = target ? clamp(num / target, 0, 1) : null;
      return {
        numeric_value: num,
        normalized_value: normalized,
        text_value: typeof value === "string" ? value.slice(0, 200) : null,
        evidence: { target, field, source: "ai_estimate", aggregation: "sum" },
      };
    }
    case "llm_tone":
      // Handled by a separate async classifier path; skip here without warning.
      return { skip: true };
    case "passthrough_category": {
      // Pre-classified tone written by an upstream emitter (e.g. wellbeing
      // derivation). The "answer" is the category string itself ("good" |
      // "okay" | "bad"); optional numeric_value / normalized_value come from
      // opts.metadata so insights can still read a pct.
      const cat = typeof value === "string" ? value : null;
      if (!cat) return { skip: true };
      const meta = opts.metadata ?? null;
      const pct =
        meta && typeof meta === "object"
          ? toNumber((meta as Record<string, unknown>).pct)
          : null;
      const normalized = pct !== null ? clamp(pct / 100, 0, 1) : null;
      const tone = toneToClassification(cat);
      return {
        category_value: cat,
        numeric_value: pct,
        normalized_value: normalized,
        evidence: { derived: true, pct },
        ...(tone ?? {}),
      };
    }
    case "passthrough_text": {
      // Carry the raw text into observation.text_value so /analytics can
      // read snippets (e.g. reflection notes) from the pipeline instead
      // of from progress_logs directly. The optional `max` config caps
      // the snippet length for index health.
      const max = typeof cfg.max === "number" && cfg.max > 0 ? Math.floor(cfg.max) : 240;
      const text =
        typeof value === "string"
          ? value
          : value != null
            ? String(value)
            : null;
      if (!text || !text.trim()) return { skip: true };
      return { text_value: text.slice(0, max) };
    }
    default:
      return { skip: true };
  }
}
