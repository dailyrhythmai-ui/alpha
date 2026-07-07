/**
 * Reads today's meditation entries from `progress_logs.prg_meditation_minutes`.
 * Each row is a session (entries[] supports multiple per day); we sum minutes
 * and count sessions. Cheap query, used by `MeditationHomeCard`.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { todayIsoInZone } from "@/lib/local-date";

export interface MeditationTodaySummary {
  minutes: number;
  sessions: number;
  lastTechnique: string | null;
}

export function useMeditationToday(timezone: string | null = null): {
  data: MeditationTodaySummary;
  isLoading: boolean;
} {
  const logDate = todayIsoInZone(timezone);
  const { data, isLoading } = useQuery({
    queryKey: ["meditation", "today", logDate],
    staleTime: 30_000,
    queryFn: async (): Promise<MeditationTodaySummary> => {
      const { data: rows, error } = await supabase
        .from("progress_logs")
        .select("question_key, answer, created_at")
        .eq("log_date", logDate)
        .in("question_key", ["prg_meditation_minutes", "prg_meditation_technique"])
        .order("created_at", { ascending: true });
      if (error || !rows) return { minutes: 0, sessions: 0, lastTechnique: null };

      let minutes = 0;
      let sessions = 0;
      let lastTechnique: string | null = null;
      for (const row of rows) {
        if (row.question_key === "prg_meditation_minutes") {
          const n = typeof row.answer === "number" ? row.answer : Number(row.answer);
          if (Number.isFinite(n) && n > 0) {
            minutes += n;
            sessions += 1;
          }
        } else if (row.question_key === "prg_meditation_technique") {
          if (typeof row.answer === "string" && row.answer.trim().length > 0) {
            lastTechnique = row.answer;
          }
        }
      }
      return { minutes, sessions, lastTechnique };
    },
  });

  return {
    data: data ?? { minutes: 0, sessions: 0, lastTechnique: null },
    isLoading,
  };
}