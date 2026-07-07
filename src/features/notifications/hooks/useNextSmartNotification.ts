/**
 * useNextSmartNotification — react-query wrapper around the
 * `getNextSmartNotification` server fn so home cards can render a live
 * countdown to the next Smart Notification fire for a given agent.
 *
 * Refetched on focus and when other UI fires the `aria:data-changed`
 * window event (same broadcast pattern SupportHomeCard uses).
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getNextSmartNotification } from "@/lib/next-smart-notification.functions";

export function useNextSmartNotification(agentKey: string) {
  const queryClient = useQueryClient();
  const key = ["next-smart-notification", agentKey] as const;

  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      callAuthedServerFn(getNextSmartNotification, { data: { agentKey } }) as Promise<{
        nextAt: string | null;
        ruleKey: string | null;
        title: string | null;
      } | null>,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: key });
    window.addEventListener("aria:data-changed", handler);
    window.addEventListener("habit:updated", handler);
    return () => {
      window.removeEventListener("aria:data-changed", handler);
      window.removeEventListener("habit:updated", handler);
    };
  }, [queryClient, agentKey]);

  return query.data ?? null;
}