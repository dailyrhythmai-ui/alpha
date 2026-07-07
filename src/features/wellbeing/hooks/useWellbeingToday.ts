/**
 * Shared loader for the wellbeing rings on Home. Calls
 * `read_wellbeing_today` (one source of truth — same data as the agent
 * card uses) and refetches whenever ARIA/UI writes fire `aria:data-changed`.
 *
 * Used by HydrationCard / NutritionCard / ActivityCard and by the Wellbeing
 * agent card so all four widgets always agree on today's totals.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callAppTool } from "@/modules/agents/app-client";
import type { WellbeingMetrics } from "../metrics";
import { ARIA_DATA_CHANGED } from "@/lib/events";

export interface WellbeingTodayResponse extends WellbeingMetrics {
  log_date: string;
  timezone: string;
  profile_complete: boolean;
}

export const WELLBEING_TODAY_QUERY_KEY = ["wellbeing", "today"] as const;

export function useWellbeingToday(): {
  data: WellbeingTodayResponse | null;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: WELLBEING_TODAY_QUERY_KEY,
    queryFn: () => callAppTool<WellbeingTodayResponse>("read_wellbeing_today"),
    staleTime: 30_000,
  });

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey: WELLBEING_TODAY_QUERY_KEY });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient]);

  return {
    data: data ?? null,
    loading: isLoading,
    refresh: async () => {
      await refetch();
    },
  };
}
