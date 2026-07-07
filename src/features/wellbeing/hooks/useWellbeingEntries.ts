/**
 * Reads ALL `prg_*` rows for a pillar/date and merges them into one
 * entry list per pillar (structured + agent free-text):
 *
 *   hydration → prg_water_glasses (structured) + prg_water_text (agent)
 *   nutrition → prg_meal_kcal    (structured) + prg_meal_text   (agent)
 *   activity  → prg_activity_kcal(structured) + prg_activity_text(agent)
 *
 * Structured rows are taken from `metadata.entries[]` (editable). Agent
 * text rows become a single entry each, with `meta.source` set so the
 * UI can render a badge ("Aria" / "Ellen"). `total` sums everything so
 * the chip on the Progress page matches the Home Wellbeing card
 * (which is also a full aggregation via `read_wellbeing_today`).
 *
 * One round-trip: we fetch all six possible rows in a single query.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ARIA_DATA_CHANGED } from "@/lib/events";

export type RingKind = "hydration" | "nutrition" | "activity";

/**
 * For each pillar: the structured key (editable rows) + the agent
 * free-text key (one row per AI-estimated entry).
 */
const KIND_TO_QKEYS: Record<RingKind, { structured: string; text: string }> = {
  hydration: { structured: "prg_water_glasses", text: "prg_water_text" },
  nutrition: { structured: "prg_meal_kcal", text: "prg_meal_text" },
  activity: { structured: "prg_activity_kcal", text: "prg_activity_text" },
};

const ALL_KEYS: string[] = Object.values(KIND_TO_QKEYS).flatMap((p) => [
  p.structured,
  p.text,
]);

function kindForKey(qk: string): RingKind | null {
  for (const kind of Object.keys(KIND_TO_QKEYS) as RingKind[]) {
    const pair = KIND_TO_QKEYS[kind];
    if (pair.structured === qk || pair.text === qk) return kind;
  }
  return null;
}

function isTextKey(qk: string): boolean {
  return qk.endsWith("_text");
}

/** Normalize `progress_logs.source` (e.g. "aria_voice", "ellen") to a UI tag. */
function normalizeSource(raw: unknown): "aria" | "ellen" | "manual" | null {
  if (typeof raw !== "string") return null;
  const s = raw.toLowerCase();
  if (s.includes("ellen")) return "ellen";
  if (s.includes("aria") || s === "agent" || s === "voice" || s === "elevenlabs")
    return "aria";
  if (s === "manual") return "manual";
  return null;
}

export interface WellbeingEntry {
  id: string;
  amount: number;
  note: string | null;
  label: string | null;
  meta: Record<string, unknown> | null;
  at: string;
}

export interface RingEntries {
  total: number;
  entries: WellbeingEntry[];
}

export type WellbeingEntriesByKind = Record<RingKind, RingEntries>;

function emptyByKind(): WellbeingEntriesByKind {
  return {
    hydration: { total: 0, entries: [] },
    nutrition: { total: 0, entries: [] },
    activity: { total: 0, entries: [] },
  };
}

export function useWellbeingEntries(logDate: string): {
  data: WellbeingEntriesByKind;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const queryClient = useQueryClient();
  const queryKey = ["wellbeing", "entries", logDate] as const;
  const { data, isLoading, refetch } = useQuery({
    queryKey,
    staleTime: 30_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase
      .from("progress_logs")
      .select("id, question_key, answer, metadata, source, created_at")
      .eq("log_date", logDate)
      .in("question_key", ALL_KEYS);
      if (error) {
        console.error("useWellbeingEntries failed", error);
        return emptyByKind();
      }
    const next = emptyByKind();
    for (const row of rows ?? []) {
      const qk = row.question_key as string;
      const kind = kindForKey(qk);
      if (!kind) continue;
      const meta = (row.metadata as Record<string, unknown> | null) ?? {};
      const ans = row.answer as unknown;
      const createdAt = (row.created_at as string) ?? new Date().toISOString();

      if (isTextKey(qk)) {
        // Agent free-text row → one entry. Amount comes from the AI
        // estimator (kcal / glasses) written into metadata.ai_estimate.
        const ai = (meta.ai_estimate as Record<string, unknown> | undefined) ?? null;
        const aiAmount =
          kind === "hydration"
            ? Number(ai?.glasses)
            : Number(ai?.kcal);
        const amount = Number.isFinite(aiAmount) ? aiAmount : 0;
        const text =
          typeof ans === "string"
            ? ans.replace(/^\[[^\]]+\]\s*/, "").trim()
            : typeof ans === "object" && ans && typeof (ans as { text?: unknown }).text === "string"
              ? ((ans as { text: string }).text)
              : "";
        const source = normalizeSource(row.source) ?? "aria";
        const entry: WellbeingEntry = {
          id: String(row.id),
          amount,
          note: text.length > 0 ? text : null,
          label: null,
          meta: {
            source,
            ai_estimate: ai ?? null,
            row_kind: "agent_text",
          },
          at: createdAt,
        };
        next[kind].entries.push(entry);
        next[kind].total += amount;
        continue;
      }

      // Structured row: prefer metadata.entries[] (editable per-entry).
      const total = typeof ans === "number" ? ans : Number(ans);
      const rawArr = Array.isArray(meta.entries)
        ? (meta.entries as Array<Record<string, unknown>>)
        : [];
      const entries: WellbeingEntry[] = rawArr.map((e, idx) => ({
        id: typeof e.id === "string" ? e.id : `synthetic-${idx}`,
        amount: Number(e.amount) || 0,
        note: typeof e.note === "string" ? e.note : null,
        label: typeof e.label === "string" ? e.label : null,
        meta: (e.meta as Record<string, unknown> | null) ?? null,
        at: typeof e.at === "string" ? e.at : createdAt,
      }));
      // Synthetic single-entry fallback so legacy rows are still editable.
      if (entries.length === 0 && Number.isFinite(total) && total > 0) {
        entries.push({
          id: "legacy",
          amount: total,
          note: null,
          label: null,
          meta: null,
          at: createdAt,
        });
      }
      next[kind].entries.push(...entries);
      next[kind].total += Number.isFinite(total) ? total : 0;
    }
      return next;
    },
  });

  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey });
    };
    window.addEventListener(ARIA_DATA_CHANGED, handler);
    return () => window.removeEventListener(ARIA_DATA_CHANGED, handler);
  }, [queryClient, logDate]);

  return {
    data: data ?? emptyByKind(),
    loading: isLoading,
    refresh: async () => {
      await refetch();
    },
  };
}
