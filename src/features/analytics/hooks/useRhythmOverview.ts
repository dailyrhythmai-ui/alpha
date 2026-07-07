import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { browserTimezone, shiftIsoDate, todayIsoInZone, weekStartIso } from "@/lib/local-date";
import { DEFAULT_SECTION_KEYS, metaFor } from "../sectionMeta";

export type SectionStat = { name: string; pct: number };
export type WeekGridDay = {
  date: string;
  day: string;
  sections: { name: string; status: "done" | "partial" | "none" }[];
};

export type RhythmOverview = {
  loading: boolean;
  totalDays: number;
  rangeDays: number;
  streak: number;
  completionPct: number;
  perSection: SectionStat[];
  mostLogged: string[];
  mostMissed: string[];
  weekGrid: WeekGridDay[];
  bestDay: string | null;
  weakestSection: string | null;
  reload: () => void;
};

type Row = { log_date: string; section: string | null; answer: unknown };

function isMeaningfulAnswer(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "boolean") return true; // both true/false count as "answered"
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") {
    const obj = v as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 0) return false;
    // Reject sentinels like { value: null } / { value: "" }
    if (keys.length === 1 && "value" in obj) return isMeaningfulAnswer(obj.value);
    return true;
  }
  return false;
}

const SECTION_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_SECTION_KEYS.map((k) => [k, metaFor(k).label]),
);

function normaliseSection(raw: string | null): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (DEFAULT_SECTION_KEYS.includes(s as (typeof DEFAULT_SECTION_KEYS)[number])) return s;
  // best-effort aliases
  if (s.startsWith("wake")) return "wake_up";
  if (s.startsWith("wind")) return "wind_down";
  if (s.includes("reflect")) return "reflection";
  if (s.includes("sleep")) return "sleep";
  if (s.includes("work")) return "work";
  if (s.includes("well")) return "wellness";
  return null;
}

const DAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * How many logs in a given section on a given day count as "done" (green).
 * Sections with multiple sub-questions need 2+ to qualify; single-entry
 * sections like reflection are "done" with one log.
 */
const DONE_THRESHOLD: Record<string, number> = {
  reflection: 1,
};
const DEFAULT_DONE_THRESHOLD = 2;
function doneThreshold(sectionKey: string): number {
  return DONE_THRESHOLD[sectionKey] ?? DEFAULT_DONE_THRESHOLD;
}

function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return DAY_LABEL[dt.getUTCDay()];
}

export function useRhythmOverview(
  rangeDays: number,
  opts?: { windowStart?: string; windowEnd?: string },
): RhythmOverview {
  const windowStartOpt = opts?.windowStart ?? null;
  const windowEndOpt = opts?.windowEnd ?? null;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const tz = browserTimezone();
      const today = todayIsoInZone(tz);
      const end = windowEndOpt ?? today;
      const start = windowStartOpt ?? shiftIsoDate(end, -(rangeDays - 1));
      const { data, error } = await supabase
        .from("progress_logs")
        .select("log_date, section, answer")
        .gte("log_date", start)
        .lte("log_date", end)
        .order("log_date", { ascending: false });
      if (cancelled) return;
      if (error) {
        console.error("[useRhythmOverview] failed", error);
        setRows([]);
      } else {
        setRows((data ?? []) as Row[]);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [rangeDays, reloadTick, windowStartOpt, windowEndOpt]);

  return useMemo<RhythmOverview>(() => {
    const tz = browserTimezone();
    const today = todayIsoInZone(tz);
    // The week we display: Monday of the selected window if any, else
    // Monday of the week containing today (in user's tz).
    const anchor = windowEndOpt ?? today;
    const monday = weekStartIso(windowStartOpt ?? anchor);
    const weekDates: string[] = Array.from({ length: 7 }, (_, i) => shiftIsoDate(monday, i));
    // Cap "future" for best-day calculation: never beyond today for the
    // current week, never beyond window end for past weeks.
    const lastVisible = windowEndOpt ?? today;
    // Daily Rhythm grid intentionally excludes meditation for now —
    // it's tracked elsewhere on the analytics page.
    const sectionKeys = DEFAULT_SECTION_KEYS.filter((k) => k !== "meditation");
    const sectionNames = sectionKeys.map((k) => SECTION_LABELS[k]);

    const list = rows ?? [];

    // count per (date, sectionKey)
    const countMap = new Map<string, Map<string, number>>();
    const daysWithLogs = new Set<string>();
    for (const r of list) {
      if (!r.log_date) continue;
      if (!isMeaningfulAnswer(r.answer)) continue;
      daysWithLogs.add(r.log_date);
      const sec = normaliseSection(r.section);
      if (!sec) continue;
      let m = countMap.get(r.log_date);
      if (!m) {
        m = new Map();
        countMap.set(r.log_date, m);
      }
      m.set(sec, (m.get(sec) ?? 0) + 1);
    }

    // Streak: trailing consecutive days with ≥1 log up to the window's end.
    const streakAnchor = windowEndOpt ?? today;
    let streak = 0;
    for (let i = 0; i < rangeDays; i++) {
      const d = shiftIsoDate(streakAnchor, -i);
      if (daysWithLogs.has(d)) streak += 1;
      else break;
    }

    // Week grid for last 7 days.
    const weekGrid: WeekGridDay[] = weekDates.map((date) => ({
      date,
      day: dayLabel(date),
      sections: sectionKeys.map((k) => {
        const c = countMap.get(date)?.get(k) ?? 0;
        const t = doneThreshold(k);
        const status: "done" | "partial" | "none" =
          c >= t ? "done" : c >= 1 ? "partial" : "none";
        return { name: SECTION_LABELS[k], status };
      }),
    }));

    // Per-section completion % over the FULL selected window (done = 1, partial = 0.5).
    const windowEnd = windowEndOpt ?? today;
    const windowDates: string[] = Array.from({ length: rangeDays }, (_, i) =>
      shiftIsoDate(windowEnd, -(rangeDays - 1 - i)),
    );
    const perSection: SectionStat[] = sectionKeys.map((k) => {
      let score = 0;
      const t = doneThreshold(k);
      for (const date of windowDates) {
        const c = countMap.get(date)?.get(k) ?? 0;
        if (c >= t) score += 1;
        else if (c >= 1) score += 0.5;
      }
      const pct = rangeDays > 0 ? Math.round((score / rangeDays) * 100) : 0;
      return { name: SECTION_LABELS[k], pct };
    });

    const completionPct =
      perSection.length > 0
        ? Math.round(perSection.reduce((a, s) => a + s.pct, 0) / perSection.length)
        : 0;

    const sortedByPct = [...perSection].sort((a, b) => b.pct - a.pct);
    const mostLogged = sortedByPct
      .filter((s) => s.pct > 0)
      .slice(0, 2)
      .map((s) => s.name);
    const mostMissed = [...perSection]
      .filter((s) => s.pct < 50)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 2)
      .map((s) => s.name);

    // Best day = day with most "done" sections in week grid
    let bestDay: string | null = null;
    let bestScore = -1;
    for (const day of weekGrid) {
      if (day.date > lastVisible) continue; // skip days that haven't happened yet
      const score = day.sections.reduce(
        (a, s) => a + (s.status === "done" ? 1 : s.status === "partial" ? 0.5 : 0),
        0,
      );
      if (score > bestScore) {
        bestScore = score;
        bestDay = day.day;
      }
    }
    if (bestScore <= 0) bestDay = null;

    const weakest = sortedByPct[sortedByPct.length - 1];
    const weakestSection = weakest && weakest.pct < 50 ? weakest.name : null;

    // Distinct logged days across the full window.
    const windowStart = windowDates[0];
    const totalDays = Array.from(daysWithLogs).filter(
      (d) => d >= windowStart && d <= windowEnd,
    ).length;

    void sectionNames;

    return {
      loading,
      totalDays,
      rangeDays,
      streak,
      completionPct,
      perSection,
      mostLogged,
      mostMissed,
      weekGrid,
      bestDay,
      weakestSection,
      reload,
    };
  }, [rows, loading, rangeDays, reload, windowStartOpt, windowEndOpt]);
}
