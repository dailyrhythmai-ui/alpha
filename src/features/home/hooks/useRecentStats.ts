import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { todayIsoInZone, browserTimezone } from "@/lib/local-date";
import type { StatusBucket } from "../components/StatusSummary";

const GOOD = "hsl(142, 71%, 45%)";
const OK = "hsl(45, 90%, 55%)";
const BAD = "hsl(0, 75%, 55%)";
const NEUTRAL = "hsl(220, 10%, 50%)";

const GOOD_KEYS = new Set([
  "good",
  "great",
  "perfect",
  "yes",
  "on_time",
  "light",
  "low",
  "calm",
  "well_rested",
  "high_energy",
  "relaxed",
  "refreshed",
  "early",
]);
const OK_KEYS = new Set([
  "okay",
  "ok",
  "fine",
  "neutral",
  "late",
  "medium",
  "moderate",
  "tired",
  "some",
  "sometimes",
  "average",
]);
const BAD_KEYS = new Set([
  "bad",
  "poor",
  "rough",
  "no",
  "very_late",
  "heavy",
  "high",
  "stressed",
  "exhausted",
  "missed",
  "skipped",
  "none",
  "never",
]);

function colorFor(key: string): string {
  const k = key.toLowerCase();
  if (GOOD_KEYS.has(k)) return GOOD;
  if (OK_KEYS.has(k)) return OK;
  if (BAD_KEYS.has(k)) return BAD;
  return NEUTRAL;
}

function answerToKey(answer: unknown): string | null {
  if (answer === null || answer === undefined || answer === "") return null;
  if (typeof answer === "boolean") return answer ? "yes" : "no";
  if (typeof answer === "number") return String(answer);
  if (typeof answer === "string") return answer;
  return null;
}

export interface RecentStats {
  buckets: StatusBucket[];
  total: number;
  loading: boolean;
}

export function useRecentStats(questionKey: string | undefined, refreshKey?: unknown): RecentStats {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["recent-stats", questionKey ?? null, refreshKey ?? null],
    enabled: Boolean(questionKey),
    staleTime: 0,
    queryFn: async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || !questionKey) return { buckets: [] as StatusBucket[], total: 0 };
      const today = todayIsoInZone(browserTimezone());
      const { data: rows } = await supabase
        .from("progress_logs")
        .select("answer")
        .eq("user_id", user.id)
        .eq("question_key", questionKey)
        .eq("log_date", today)
        .order("log_date", { ascending: false })
        .limit(30);
      const counts = new Map<string, number>();
      for (const r of rows ?? []) {
        const k = answerToKey((r as { answer: unknown }).answer);
        if (!k) continue;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const buckets: StatusBucket[] = Array.from(counts, ([key, count]) => ({
        key,
        count,
        color: colorFor(key),
      }));
      const total = buckets.reduce((s, b) => s + b.count, 0);
      return { buckets, total };
    },
  });

  useEffect(() => {
    if (!questionKey) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || cancelled) return;
      const channel = supabase
        .channel(`recent-stats-${questionKey}-${user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "progress_logs", filter: `user_id=eq.${user.id}` },
          (payload) => {
            const row = (payload.new ?? payload.old) as { question_key?: string } | null;
            if (!row || row.question_key === questionKey) {
              queryClient.invalidateQueries({ queryKey: ["recent-stats", questionKey] });
            }
          },
        )
        .subscribe();
      cleanup = () => {
        void supabase.removeChannel(channel);
      };
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [questionKey, queryClient]);

  return {
    buckets: data?.buckets ?? [],
    total: data?.total ?? 0,
    loading: isLoading,
  };
}
