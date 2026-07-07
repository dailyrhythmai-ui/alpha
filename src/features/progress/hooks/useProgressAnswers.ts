import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { submitProgressEntries } from "@/server/features/progress.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged } from "@/lib/events";
import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";
import type { ProgressLogRow } from "@/features/progress/types";
import { ANSWER_ALIAS_SOURCE_KEYS } from "../completion";
import { getCascadeClearKeys } from "../components/questionMeta";

interface UseProgressAnswersArgs {
  questions: QuestionPlanItem[];
  logs: ProgressLogRow[];
  logDate: string;
  onSaved?: () => void;
  tz?: string | null;
}

/**
 * Local map of answers keyed by question_key. Hydrated from progress_logs
 * for the active date. Only surfaces values for keys that exist in the
 * current plan, so a future deletion of a question is reflected immediately.
 *
 * Saving goes through `submitProgressEntries` (one entry per call) which
 * upserts on (user_id, question_key, log_date).
 */
export function useProgressAnswers({
  questions,
  logs,
  logDate,
  onSaved,
  tz,
}: UseProgressAnswersArgs) {
  const planKeys = useMemo(() => new Set(questions.map((q) => q.key)), [questions]);

  const initial = useMemo(() => {
    const map: Record<string, JsonValue> = {};
    for (const log of logs) {
      if (planKeys.has(log.question_key) || ANSWER_ALIAS_SOURCE_KEYS.has(log.question_key)) {
        map[log.question_key] = log.answer;
      }
    }
    return map;
  }, [logs, planKeys]);

  const [answers, setAnswers] = useState<Record<string, JsonValue>>(initial);

  // Track keys with a save in flight so background refetches (realtime,
  // explicit reloads) can't slam the optimistic value back to whatever the
  // server returned a moment earlier. Reset cleanly when the date changes.
  const inFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    inFlightRef.current = new Set();
    setAnswers(initial);
    // Reset only on date change; otherwise merge below preserves in-flight keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logDate]);

  useEffect(() => {
    setAnswers((prev) => {
      const merged: Record<string, JsonValue> = { ...initial };
      // Preserve any key the user is actively editing — server may not have
      // caught up yet, or we just optimistically set it.
      for (const k of inFlightRef.current) {
        if (k in prev) merged[k] = prev[k];
        else delete merged[k];
      }
      return merged;
    });
  }, [initial]);

  const metaByKey = useMemo<Record<string, { updated_at?: string }>>(() => {
    const map: Record<string, { updated_at?: string }> = {};
    for (const log of logs) {
      if (planKeys.has(log.question_key)) {
        map[log.question_key] = { updated_at: log.updated_at };
      }
    }
    return map;
  }, [logs, planKeys]);

  const setAnswer = useCallback(
    async (key: string, value: JsonValue) => {
      let snapshot: Record<string, JsonValue> = {};
      let cascadeKeys: string[] = [];
      setAnswers((prev) => {
        cascadeKeys = getCascadeClearKeys(key, value, prev);
        snapshot = { [key]: prev[key] };
        const next = { ...prev, [key]: value };
        for (const k of cascadeKeys) {
          snapshot[k] = prev[k];
          delete next[k];
        }
        return next;
      });
      inFlightRef.current.add(key);
      for (const k of cascadeKeys) inFlightRef.current.add(k);
      try {
        await callAuthedServerFn(
          submitProgressEntries as unknown as (a?: unknown) => Promise<unknown>,
          {
            data: {
              log_date: logDate,
              source: "manual",
              entries: [
                { question_key: key, value },
                ...cascadeKeys.map((k) => ({ question_key: k, value: null as JsonValue })),
              ],
              ...(tz ? { tz } : {}),
            },
          },
        );
        // Notify other pages/tabs (Home, Profile). The Progress page itself
        // ignores `source: "progress"` events via useDataSync's
        // ignoreSources, so the in-flight optimistic state is preserved and
        // typing doesn't feel one-letter-at-a-time.
        notifyDataChanged({ source: "progress", question_key: key });
        onSaved?.();
      } catch (error) {
        setAnswers((prev) => {
          const restored = { ...prev };
          for (const [k, v] of Object.entries(snapshot)) {
            if (v === undefined) delete restored[k];
            else restored[k] = v;
          }
          return restored;
        });
        const raw = error instanceof Error ? error.message : "Failed to save";
        const message =
          !raw || raw === "[object Response]" ? "Couldn't save, please try again" : raw;
        toast.error(message);
      } finally {
        inFlightRef.current.delete(key);
        for (const k of cascadeKeys) inFlightRef.current.delete(k);
      }
    },
    [logDate, onSaved, tz],
  );

  return { answers, setAnswer, metaByKey };
}
