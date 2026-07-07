import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAnalyticsBundle } from "@/features/analytics";
import type { AnalyticsBundle } from "@/server/features/analytics/analytics.functions";
import { triggerAnalyticsRefreshFn } from "@/server/features/analytics/analytics.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { ARIA_DATA_CHANGED } from "@/lib/events";
import {
  browserTimezone,
  isWeekEditable,
  shiftIsoDate,
  todayIsoInZone,
} from "@/lib/local-date";

type TimeOfDay = "morning" | "afternoon" | "evening";
function currentDayPart(): TimeOfDay {
  const h = new Date().getHours();
  if (h >= 6 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  return "evening";
}

interface AnalyticsBundleContextValue {
  bundle: AnalyticsBundle | null;
  loading: boolean;
  isRefreshing: boolean;
  error: string | null;
  reload: () => void;
  rangeDays: number;
  /** Monday ISO of the week currently being viewed (when in week mode). */
  weekStart: string | null;
  /** ISO `YYYY-MM-DD` first day in the visible window (Mon when in week mode). */
  windowStart: string;
  /** ISO `YYYY-MM-DD` last day in the visible window (Sun when in week mode, today otherwise). */
  windowEnd: string;
  /** Earliest log_date this user ever recorded; null if no logs yet. */
  firstLogIso: string | null;
  /** True when the currently-viewed week is current OR previous week. */
  isEditable: boolean;
  expandedSection: string | null;
  toggleSection: (section: string) => void;
}

const Ctx = createContext<AnalyticsBundleContextValue | null>(null);

export function AnalyticsBundleProvider({
  rangeDays,
  weekStart,
  children,
  enabled = true,
}: {
  rangeDays: number;
  weekStart?: string | null;
  children: ReactNode;
  enabled?: boolean;
}) {
  const {
    bundle,
    loading,
    isRefreshing: hookRefreshing,
    error,
    reload,
  } = useAnalyticsBundle(
    weekStart ? { weekStart } : { days: rangeDays },
    { enabled },
  );
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [eventRefreshing, setEventRefreshing] = useState(false);
  const isRefreshing = hookRefreshing || eventRefreshing;
  const timerRef = useRef<number | null>(null);
  const autoRefreshedRef = useRef(false);
  const lastDayPartRef = useRef<TimeOfDay | null>(null);

  // Derive the literal window dates every card should anchor to.
  // - Week mode: Mon..Sun of the selected week.
  // - Rolling mode: today - (rangeDays - 1) .. today (user's local tz).
  const { windowStart, windowEnd } = useMemo(() => {
    if (weekStart) {
      return { windowStart: weekStart, windowEnd: shiftIsoDate(weekStart, 6) };
    }
    const tz = browserTimezone();
    const today = todayIsoInZone(tz);
    return {
      windowStart: shiftIsoDate(today, -(Math.max(1, rangeDays) - 1)),
      windowEnd: today,
    };
  }, [weekStart, rangeDays]);

  // First-visit safety net: if the bundle loads with zero observations,
  // kick analytics-refresh once per session in case the write-time kick
  // never fired for this user (e.g. logs predate the wiring, or a kick
  // failed silently). Then reload the bundle.
  useEffect(() => {
    if (!enabled) return;
    if (loading) return;
    if (autoRefreshedRef.current) return;
    if (!bundle) return;
    const totalObs = bundle.observations_summary?.total ?? 0;
    const totalResults = bundle.results?.length ?? 0;
    // Healthy: observations exist AND results were computed.
    if (totalObs > 0 && totalResults > 0) {
      autoRefreshedRef.current = true;
      return;
    }
    // Otherwise re-kick once: either no observations yet, or observations
    // exist but the recompute step never produced results.
    autoRefreshedRef.current = true;
    setEventRefreshing(true);
    void (async () => {
      try {
        await callAuthedServerFn(triggerAnalyticsRefreshFn as unknown as () => Promise<unknown>);
        reload();
      } catch (e) {
        console.warn("[analytics] first-visit refresh failed", e);
      } finally {
        if (timerRef.current != null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setEventRefreshing(false), 1500);
      }
    })();
  }, [enabled, loading, bundle, reload]);

  // Show "refreshing…" briefly after any progress/support/voice write so users
  // know the analytics-refresh kicked by that save is in flight. Also
  // reload the bundle on a short delay so the new observations + results
  // land in the UI without a manual refresh.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onAria = (event: Event) => {
      const detail = (event as CustomEvent).detail as { source?: unknown } | undefined;
      const source = typeof detail?.source === "string" ? detail.source : undefined;
      if (!source) return;
      if (source === "profile") return; // profile edits don't move analytics
      setEventRefreshing(true);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      // Give the edge `analytics-refresh` a moment to land, then re-read
      // the bundle so the cards reflect the cleared / new values.
      timerRef.current = window.setTimeout(() => {
        reload();
        setEventRefreshing(false);
      }, 1500);
    };
    window.addEventListener(ARIA_DATA_CHANGED, onAria);
    return () => {
      window.removeEventListener(ARIA_DATA_CHANGED, onAria);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, [reload]);

  // Time-of-day boundary refresh: when the clock crosses 06:00 / 12:00 / 18:00
  // (morning → afternoon → evening), kick analytics-refresh so the Focus card
  // generates the new block's insight even if the user hasn't logged anything
  // new. Only active when viewing the current week (or rolling range).
  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    // Only refresh on boundary when the visible window includes today.
    const tz = browserTimezone();
    if (todayIsoInZone(tz) !== windowEnd) return;

    lastDayPartRef.current = currentDayPart();
    const tick = () => {
      const now = currentDayPart();
      if (lastDayPartRef.current && now !== lastDayPartRef.current) {
        lastDayPartRef.current = now;
        setEventRefreshing(true);
        void (async () => {
          try {
            await callAuthedServerFn(
              triggerAnalyticsRefreshFn as unknown as () => Promise<unknown>,
            );
            reload();
          } catch (e) {
            console.warn("[analytics] day-part boundary refresh failed", e);
          } finally {
            if (timerRef.current != null) window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(
              () => setEventRefreshing(false),
              1500,
            );
          }
        })();
      }
    };
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [enabled, windowEnd, reload]);

  const value = useMemo<AnalyticsBundleContextValue>(
    () => ({
      bundle,
      loading,
      isRefreshing,
      error,
      reload,
      rangeDays,
      weekStart: weekStart ?? null,
      windowStart,
      windowEnd,
      firstLogIso: bundle?.first_log_iso ?? null,
      isEditable: weekStart ? isWeekEditable(weekStart, browserTimezone()) : true,
      expandedSection,
      toggleSection: (section: string) =>
        setExpandedSection((prev) => (prev === section ? null : section)),
    }),
    [bundle, loading, isRefreshing, error, reload, rangeDays, weekStart, windowStart, windowEnd, expandedSection],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAnalyticsBundleContext() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAnalyticsBundleContext must be used inside AnalyticsBundleProvider");
  return v;
}
