/**
 * Loads today's reflection note (text + LLM-classified tone) for the Home
 * mood card. Reads from `progress_logs` (under `prg_reflection_summary`)
 * for the text, and from the `analytics_text_classifications` cache for
 * the tone — both of which are owned by the analytics pipeline. Refreshes
 * when any UI fires `aria:data-changed`.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { ARIA_DATA_CHANGED } from "@/lib/events";
import { getReflectionToday } from "@/server/features/wellbeing/log.functions";

export type ReflectionTone = "good" | "okay" | "bad" | null;

export interface ReflectionTodayState {
  loading: boolean;
  text: string | null;
  tone: ReflectionTone;
  refresh: () => Promise<void>;
}

export const TODAY_REFLECTION_QUERY_KEY = ["wellbeing", "today-reflection"] as const;

export function useTodayReflection(): ReflectionTodayState {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: TODAY_REFLECTION_QUERY_KEY,
    staleTime: 30_000,
    queryFn: async () => {
      const res = (await callAuthedServerFn(
        getReflectionToday as unknown as (a?: unknown) => Promise<{
          text: string | null;
          tone: ReflectionTone;
        }>,
        { data: {} },
      )) as { text: string | null; tone: ReflectionTone } | null;
      return res ?? { text: null, tone: null as ReflectionTone };
    },
  });

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey: TODAY_REFLECTION_QUERY_KEY });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient]);

  return {
    loading: isLoading,
    text: data?.text ?? null,
    tone: data?.tone ?? null,
    refresh: async () => {
      await refetch();
    },
  };
}
