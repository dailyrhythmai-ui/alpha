/**
 * Per-day quantitative series for the four Wellness pillars.
 *
 * ARCHITECTURE: this hook reads ONLY from the analytics pipeline
 * (`analytics_observations`). It deliberately does NOT touch
 * `progress_logs` directly — that way the dots, totals, and mood points
 * the user sees on /analytics are the literal same rows the agent's
 * `read_analytics_observations` tool returns. Single source of truth.
 *
 * The normalizer (`supabase/functions/_shared/analytics/normalizers.ts`)
 * copies `progress_logs.metadata.entries` into
 * `analytics_observations.evidence_json.entries`, so per-event timestamps
 * survive the pipeline.
 *
 * - hydration → wellbeing.hydration_glasses (sum per day; entries[] = sips)
 * - nutrition → wellbeing.kcal_in           (sum per day; entries[] = meals)
 * - activity  → wellbeing.kcal_out          (sum per day; entries[] = workouts)
 * - mood      → wellness.mood_tags          (entries[] = taps {at, tag})
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ARIA_DATA_CHANGED } from "@/lib/events";
import { browserTimezone, shiftIsoDate, todayIsoInZone } from "@/lib/local-date";
import { getMoodTagTone } from "@/features/progress";

export type DailyPoint = { date: string; value: number };
export type MoodRank = 1 | 2 | 3; // bad=1, okay=2, good=3
export type MoodPoint = { date: string; at: string; rank: MoodRank };
/** One individual log entry (e.g. one glass, one meal, one workout). */
export type PillarEvent = { date: string; at: string; amount: number };

export interface PillarSeries {
  hydration: { points: DailyPoint[]; events: PillarEvent[]; unit: "glasses" };
  nutrition: { points: DailyPoint[]; events: PillarEvent[]; unit: "kcal" };
  activity: { points: DailyPoint[]; events: PillarEvent[]; unit: "kcal" };
  mood: { points: MoodPoint[] };
  /** Day strings (ISO) spanning the window in chronological order. */
  dates: string[];
}

const KEYS = {
  hydration: "wellbeing.hydration_glasses",
  nutrition: "wellbeing.kcal_in",
  activity: "wellbeing.kcal_out",
  moodTags: "wellness.mood_tags",
} as const;

const ALL_KEYS: string[] = [KEYS.hydration, KEYS.nutrition, KEYS.activity, KEYS.moodTags];

function rankForMoodTag(value: string): MoodRank | null {
  const tone = getMoodTagTone(value);
  if (tone === "good") return 3;
  if (tone === "okay") return 2;
  if (tone === "bad") return 1;
  return null;
}

function rankForCategory(cat: string | null | undefined): MoodRank | null {
  if (cat === "good") return 3;
  if (cat === "okay" || cat === "ok") return 2;
  if (cat === "bad") return 1;
  return null;
}

/** Read `evidence_json.entries` defensively as an array of plain objects. */
function readEntries(evidence: unknown): Array<Record<string, unknown>> {
  if (!evidence || typeof evidence !== "object") return [];
  const arr = (evidence as { entries?: unknown }).entries;
  return Array.isArray(arr)
    ? (arr.filter((x) => x && typeof x === "object") as Array<Record<string, unknown>>)
    : [];
}

export function usePillarDailySeries(
  rangeDays: number,
  opts?: { windowStart?: string; windowEnd?: string },
): {
  data: PillarSeries;
  loading: boolean;
} {
  const windowStartOpt = opts?.windowStart ?? null;
  const windowEndOpt = opts?.windowEnd ?? null;
  const queryClient = useQueryClient();
  const queryKey = [
    "analytics",
    "pillar-series",
    rangeDays,
    windowStartOpt,
    windowEndOpt,
  ] as const;

  const { data, isLoading } = useQuery({
    queryKey,
    staleTime: 30_000,
    queryFn: async (): Promise<PillarSeries> => {
      const tz = browserTimezone();
      const today = todayIsoInZone(tz);
      const end = windowEndOpt ?? today;
      const start = windowStartOpt ?? shiftIsoDate(end, -(rangeDays - 1));
      // Number of days in the window (inclusive). Falls back to rangeDays.
      const daysSpan = (() => {
        if (!windowStartOpt || !windowEndOpt) return rangeDays;
        const a = Date.UTC(
          ...(windowStartOpt.split("-").map(Number) as [number, number, number]),
        );
        const b = Date.UTC(
          ...(windowEndOpt.split("-").map(Number) as [number, number, number]),
        );
        return Math.max(1, Math.round((b - a) / 86400000) + 1);
      })();
      const dates = Array.from({ length: daysSpan }, (_, i) => shiftIsoDate(start, i));

      const empty: PillarSeries = {
        hydration: { points: dates.map((d) => ({ date: d, value: 0 })), events: [], unit: "glasses" },
        nutrition: { points: dates.map((d) => ({ date: d, value: 0 })), events: [], unit: "kcal" },
        activity: { points: dates.map((d) => ({ date: d, value: 0 })), events: [], unit: "kcal" },
        mood: { points: [] },
        dates,
      };

      const { data: rows, error } = await supabase
        .from("analytics_observations")
        .select(
          "analytics_key, log_date, observed_at, numeric_value, category_value, tag_values, evidence_json",
        )
        .gte("log_date", start)
        .lte("log_date", end)
        .eq("status", "active")
        .in("analytics_key", ALL_KEYS);

      if (error) {
        console.error("[usePillarDailySeries] failed", error);
        return empty;
      }

      const hydration = new Map<string, number>(dates.map((d) => [d, 0]));
      const nutrition = new Map<string, number>(dates.map((d) => [d, 0]));
      const activity = new Map<string, number>(dates.map((d) => [d, 0]));
      const mood: MoodPoint[] = [];
      const hydrationEvents: PillarEvent[] = [];
      const nutritionEvents: PillarEvent[] = [];
      const activityEvents: PillarEvent[] = [];

      const pushQuantEvents = (
        bucket: PillarEvent[],
        date: string,
        observedAt: string,
        numericValue: number,
        evidence: unknown,
      ) => {
        const entries = readEntries(evidence);
        if (entries.length > 0) {
          for (const e of entries) {
            const amount = Number((e as { amount?: unknown }).amount);
            if (!Number.isFinite(amount) || amount <= 0) continue;
            const at = typeof e.at === "string" ? (e.at as string) : observedAt;
            bucket.push({ date, at, amount });
          }
          return;
        }
        // No per-entry breakdown — fall back to a single synthetic event so
        // the timeline still shows a dot at the recorded time.
        if (Number.isFinite(numericValue) && numericValue > 0) {
          bucket.push({ date, at: observedAt, amount: numericValue });
        }
      };

      for (const row of rows ?? []) {
        const ak = row.analytics_key as string;
        const date = row.log_date as string;
        const observedAt = (row.observed_at as string) ?? date;
        const num = Number(row.numeric_value ?? 0);

        if (!hydration.has(date)) continue; // outside window (defensive)

        if (ak === KEYS.hydration) {
          hydration.set(date, (hydration.get(date) ?? 0) + (Number.isFinite(num) ? num : 0));
          pushQuantEvents(hydrationEvents, date, observedAt, num, row.evidence_json);
        } else if (ak === KEYS.nutrition) {
          nutrition.set(date, (nutrition.get(date) ?? 0) + (Number.isFinite(num) ? num : 0));
          pushQuantEvents(nutritionEvents, date, observedAt, num, row.evidence_json);
        } else if (ak === KEYS.activity) {
          activity.set(date, (activity.get(date) ?? 0) + (Number.isFinite(num) ? num : 0));
          pushQuantEvents(activityEvents, date, observedAt, num, row.evidence_json);
        } else if (ak === KEYS.moodTags) {
          // Per-tap detail lives in evidence_json.entries: [{at, tag}, ...].
          // Fall back to tag_values (aggregated) anchored at observed_at when
          // no per-tap detail is available.
          const entries = readEntries(row.evidence_json);
          if (entries.length > 0) {
            for (const e of entries) {
              const tag = typeof e.tag === "string" ? (e.tag as string) : null;
              const at = typeof e.at === "string" ? (e.at as string) : observedAt;
              if (!tag) continue;
              const rank = rankForMoodTag(tag);
              if (rank) mood.push({ date, at, rank });
            }
            continue;
          }
          const tags = Array.isArray(row.tag_values) ? (row.tag_values as string[]) : [];
          if (tags.length > 0) {
            for (const t of tags) {
              const rank = rankForMoodTag(t);
              if (rank) mood.push({ date, at: observedAt, rank });
            }
          } else {
            // Last resort: derive a single dot from the majority category.
            const rank = rankForCategory(row.category_value as string | null);
            if (rank) mood.push({ date, at: observedAt, rank });
          }
        }
      }

      return {
        hydration: {
          points: dates.map((d) => ({ date: d, value: Math.round((hydration.get(d) ?? 0) * 10) / 10 })),
          events: hydrationEvents,
          unit: "glasses",
        },
        nutrition: {
          points: dates.map((d) => ({ date: d, value: Math.round(nutrition.get(d) ?? 0) })),
          events: nutritionEvents,
          unit: "kcal",
        },
        activity: {
          points: dates.map((d) => ({ date: d, value: Math.round(activity.get(d) ?? 0) })),
          events: activityEvents,
          unit: "kcal",
        },
        mood: { points: mood },
        dates,
      };
    },
  });

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient, rangeDays, windowStartOpt, windowEndOpt]);

  const fallback: PillarSeries = {
    hydration: { points: [], events: [], unit: "glasses" },
    nutrition: { points: [], events: [], unit: "kcal" },
    activity: { points: [], events: [], unit: "kcal" },
    mood: { points: [] },
    dates: [],
  };

  return { data: data ?? fallback, loading: isLoading };
}