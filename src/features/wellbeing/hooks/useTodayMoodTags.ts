/**
 * Loads today's `prg_mood_tags` options + per-tap entries for the Home
 * "How are you now?" card. Each tap on a chip appends a timestamped entry
 * to today's `prg_mood_tags` row (`metadata.entries`), so users can stack
 * multiple "Calm" check-ins through the day. The row's `answer` stays the
 * unique list of tags currently still tapped, so existing readers and
 * analytics keep working unchanged. The tally counts every tap.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged, ARIA_DATA_CHANGED } from "@/lib/events";
import { todayIsoInZone } from "@/lib/local-date";
import { getProgressPlan, getProgressLogsForDate } from "@/server/features/progress.functions";
import { logMoodTagCheckin, deleteMoodTagEntry } from "@/server/features/wellbeing/log.functions";
import type { ProgressLogRow, ProgressPlanItem } from "@/features/progress/types";
import { getMoodTagTone, type FeelingTone } from "@/features/progress";
import type { QuestionOption } from "@/shared/types/questions";

const MOOD_TAGS_KEY = "prg_mood_tags";
export const MOOD_TAGS_QUERY_KEY = ["wellbeing", "mood-tags-today"] as const;

export interface MoodTagsTally {
  good: number;
  okay: number;
  bad: number;
}

export interface MoodTagEntry {
  tag: string;
  at: string;
}

export interface UseTodayMoodTagsState {
  loading: boolean;
  options: QuestionOption[];
  entries: MoodTagEntry[];
  counts: Record<string, number>;
  tally: MoodTagsTally;
  addTap: (value: string) => Promise<void>;
  removeTap: (at: string) => Promise<void>;
  busy: string | null;
}

function readEntries(meta: unknown): MoodTagEntry[] {
  if (!meta || typeof meta !== "object") return [];
  const arr = (meta as { entries?: unknown }).entries;
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (e): e is MoodTagEntry =>
      Boolean(e) &&
      typeof (e as MoodTagEntry).tag === "string" &&
      typeof (e as MoodTagEntry).at === "string",
  );
}

interface MoodTagsData {
  options: QuestionOption[];
  entries: MoodTagEntry[];
}

export function useTodayMoodTags(): UseTodayMoodTagsState {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const skipNextRef = useRef(false);

  const { data, isLoading } = useQuery<MoodTagsData>({
    queryKey: MOOD_TAGS_QUERY_KEY,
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
      const questions = plan && plan.enabled ? plan.questions : [];
      const q = questions.find((x) => x.key === MOOD_TAGS_KEY);
      const log = logsRes.logs.find((l) => l.question_key === MOOD_TAGS_KEY);
      return {
        options: q?.options ?? [],
        entries: readEntries(log?.metadata),
      };
    },
  });

  const options = data?.options ?? [];
  const entries = useMemo(() => data?.entries ?? [], [data]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ source?: string; question_key?: string }>).detail;
      if (skipNextRef.current && detail?.question_key === MOOD_TAGS_KEY) {
        skipNextRef.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: MOOD_TAGS_QUERY_KEY });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient]);

  const setEntriesOptimistic = (next: MoodTagEntry[]) => {
    queryClient.setQueryData<MoodTagsData>(MOOD_TAGS_QUERY_KEY, (prev) => ({
      options: prev?.options ?? options,
      entries: next,
    }));
  };

  const addTap = useCallback(
    async (value: string) => {
      if (busy) return;
      const previous = entries;
      const optimistic: MoodTagEntry = { tag: value, at: new Date().toISOString() };
      setEntriesOptimistic([...previous, optimistic]);
      setBusy(value);
      try {
        skipNextRef.current = true;
        await callAuthedServerFn(
          logMoodTagCheckin as unknown as (a?: unknown) => Promise<unknown>,
          { data: { tag: value } },
        );
        notifyDataChanged({ source: "progress", question_key: MOOD_TAGS_KEY });
      } catch (err) {
        skipNextRef.current = false;
        setEntriesOptimistic(previous);
        const raw = err instanceof Error ? err.message : "Couldn't save";
        toast.error(raw === "[object Response]" ? "Couldn't save, please try again" : raw);
      } finally {
        setBusy(null);
      }
    },
    [busy, entries],
  );

  const removeTap = useCallback(
    async (at: string) => {
      if (busy) return;
      const previous = entries;
      setEntriesOptimistic(previous.filter((e) => e.at !== at));
      setBusy(at);
      try {
        skipNextRef.current = true;
        await callAuthedServerFn(
          deleteMoodTagEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { at } },
        );
        notifyDataChanged({ source: "progress", question_key: MOOD_TAGS_KEY });
      } catch (err) {
        skipNextRef.current = false;
        setEntriesOptimistic(previous);
        toast.error(err instanceof Error ? err.message : "Couldn't delete");
      } finally {
        setBusy(null);
      }
    },
    [busy, entries],
  );

  const counts = useMemo<Record<string, number>>(() => {
    const c: Record<string, number> = {};
    for (const e of entries) c[e.tag] = (c[e.tag] ?? 0) + 1;
    return c;
  }, [entries]);

  const tally = useMemo<MoodTagsTally>(() => {
    const t: MoodTagsTally = { good: 0, okay: 0, bad: 0 };
    for (const e of entries) {
      const tone: FeelingTone = getMoodTagTone(e.tag);
      if (tone === "good" || tone === "okay" || tone === "bad") t[tone] += 1;
    }
    return t;
  }, [entries]);

  return { loading: isLoading, options, entries, counts, tally, addTap, removeTap, busy };
}
