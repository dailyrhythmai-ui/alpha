/**
 * useRoutines — single source of truth for the agent spine's routine list.
 *
 * Why: every agent home card (Wake, Meditation, Wellbeing, Habit, Support…)
 * needs the same `listAgentRoutinesFn` payload. Before this hook each card
 * fired its own fetch on mount, so a single /home render produced 5+
 * identical round-trips. React Query dedupes by key — wrapping the fetch
 * here means N cards share 1 request and 1 cache entry.
 *
 * Invalidation: any surface that mutates routines dispatches
 * `aria:data-changed` (and `support:updated`); we listen and invalidate the
 * cache, which triggers exactly one refetch shared across all consumers.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { listAgentRoutinesFn } from "@/server/features/agent/agent.functions";
import type { AgentRoutineRow } from "@/server/features/agent/types";

export const ROUTINES_QUERY_KEY = ["support-routines"] as const;

export function useRoutines() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ROUTINES_QUERY_KEY,
    staleTime: 30_000,
    queryFn: async () => {
      const res = (await callAuthedServerFn(listAgentRoutinesFn)) as {
        routines: AgentRoutineRow[];
      } | null;
      return res?.routines ?? [];
    },
  });

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ROUTINES_QUERY_KEY });
    };
    window.addEventListener("aria:data-changed", invalidate);
    window.addEventListener("support:updated", invalidate);
    return () => {
      window.removeEventListener("aria:data-changed", invalidate);
      window.removeEventListener("support:updated", invalidate);
    };
  }, [queryClient]);

  return { routines: data ?? [], loading: isLoading };
}

/**
 * Convenience: find one routine by (agent_key, routine_key) from the shared
 * cache. Optional matcher lets callers add extra constraints (e.g. context).
 */
export function useRoutine(
  agentKey: string,
  routineKey: string,
  matcher?: (r: AgentRoutineRow) => boolean,
) {
  const { routines, loading } = useRoutines();
  const routine =
    routines.find(
      (r) =>
        r.agent_key === agentKey && r.routine_key === routineKey && (matcher ? matcher(r) : true),
    ) ?? null;
  return { routine, loading };
}
