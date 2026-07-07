import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getAnalyticsBundleFn,
  type AnalyticsBundle,
} from "@/server/features/analytics/analytics.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

/**
 * Stable cache key for the analytics bundle. Exported so other code paths
 * (mutations, realtime bridges) can invalidate the bundle without going
 * through the hook.
 */
export const analyticsBundleQueryKey = (params: {
  days?: number;
  weekStart?: string;
}) =>
  ["analytics", "bundle", params.weekStart ?? null, params.days ?? null] as const;

/**
 * Load the analytics bundle for either a "last N days from today" window
 * (`days`) or a specific Mon→Sun calendar week (`weekStart`). When
 * `weekStart` is provided it wins; cards on the page render that week.
 *
 * Backed by TanStack Query: dedupes concurrent reads, caches per window,
 * and exposes `reload()` as an `invalidateQueries` call so consumers
 * don't have to know about the cache.
 */
export function useAnalyticsBundle(
  params: { days?: number; weekStart?: string } | number = 30,
  options: { enabled?: boolean } = {},
) {
  const { days, weekStart } =
    typeof params === "number" ? { days: params, weekStart: undefined } : params;
  const enabled = options.enabled ?? true;
  const queryClient = useQueryClient();
  const queryKey = analyticsBundleQueryKey({ days, weekStart });

  const query = useQuery<AnalyticsBundle | null, Error>({
    queryKey,
    queryFn: async () => {
      const payload: { days?: number; week_start?: string } = weekStart
        ? { week_start: weekStart }
        : { days: days ?? 30 };
      const next = await callAuthedServerFn<AnalyticsBundle>(
        getAnalyticsBundleFn,
        { data: payload },
      );
      // null = no active session yet; route-level auth gate will redirect.
      return next ?? null;
    },
    enabled,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  const reload = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  return {
    bundle: query.data ?? null,
    // Initial load only — keeps the previous bundle visible while the
    // window changes (placeholderData above).
    loading: query.isLoading,
    isRefreshing: query.isFetching && !query.isLoading,
    error: query.error ? query.error.message : null,
    reload,
  };
}
