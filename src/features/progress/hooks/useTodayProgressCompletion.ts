import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { todayIsoInZone } from "@/lib/local-date";
import { ARIA_DATA_CHANGED } from "@/lib/events";
import { getProgressPlan, getProgressLogsForDate } from "@/server/features/progress.functions";
import { groupQuestionsBySection, type ProgressSection } from "../grouping";
import { countDoneSections } from "../completion";
import { ANSWER_ALIAS_SOURCE_KEYS } from "../completion";
import { isQuestionOwnedByCard } from "@/modules/agents/progress-card-registry";
import type { ProgressLogRow, ProgressPlanItem } from "../types";
import type { JsonValue } from "@/shared/types/questions";

export const TODAY_PROGRESS_QUERY_KEY = ["progress", "today-completion"] as const;

interface LoadedData {
  sections: ProgressSection[];
  answers: Record<string, JsonValue>;
}

/**
 * Loads the user's progress plan + today's logs and exposes section-level
 * completion. Reuses the same server fns and grouping the Progress page
 * already calls — no new backend.
 *
 * Refreshes on `aria:data-changed` so it stays in sync as the user logs
 * from any surface.
 */
export function useTodayProgressCompletion() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<LoadedData>({
    queryKey: TODAY_PROGRESS_QUERY_KEY,
    staleTime: 30_000,
    queryFn: async () => {
      const today = todayIsoInZone(null);
      const [plan, logsRes] = await Promise.all([
        callAuthedServerFn(getProgressPlan) as Promise<
          { enabled: false } | { enabled: true; questions: ProgressPlanItem[] }
        >,
        callAuthedServerFn(getProgressLogsForDate, {
          data: { log_date: today },
        }) as Promise<{ logs: ProgressLogRow[] }>,
      ]);
      const questions: ProgressPlanItem[] = plan && plan.enabled ? plan.questions : [];
      const allSections = groupQuestionsBySection(questions);
      // Match the Progress page: hide sections whose questions are all
      // owned by registered agent cards (e.g. habit-only "Other" bucket).
      const sections = allSections.filter(
        (s) => !s.questions.every((q) => isQuestionOwnedByCard(q)),
      );
      const planKeys = new Set(questions.map((q) => q.key));
      const answers: Record<string, JsonValue> = {};
      for (const log of logsRes.logs ?? []) {
        if (planKeys.has(log.question_key) || ANSWER_ALIAS_SOURCE_KEYS.has(log.question_key)) {
          answers[log.question_key] = log.answer;
        }
      }
      return { sections, answers };
    },
  });

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey: TODAY_PROGRESS_QUERY_KEY });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient]);

  const sections = data?.sections ?? [];
  const answers = data?.answers ?? {};
  const counts = useMemo(() => countDoneSections(sections, answers), [sections, answers]);

  return {
    loading: isLoading,
    sections,
    answers,
    done: counts.done,
    total: counts.total,
  };
}
