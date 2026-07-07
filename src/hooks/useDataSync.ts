import { useEffect, useRef } from "react";
import { ARIA_DATA_CHANGED } from "@/lib/events";
import { supabase } from "@/integrations/supabase/client";

interface UseDataSyncOptions {
  /** Called when the page should re-fetch its data. */
  onRefresh: () => void;
  /** Optional Supabase realtime: subscribe to postgres_changes for these tables, filtered by user_id. */
  realtime?: { userId: string | null | undefined; tables: string[] };
  /** Ignore in-app events whose `detail.source` is in this list (prevents echo loops). */
  ignoreSources?: string[];
  /** Coalesce bursts of refreshes (default 300ms). */
  debounceMs?: number;
  /** Disable the hook (e.g. while auth is loading). */
  enabled?: boolean;
}

/**
 * Centralised cross-page data-sync hook. Combines:
 *   - the in-app `ARIA_DATA_CHANGED` window event (BroadcastChannel mirrors it cross-tab),
 *   - window `focus` and document `visibilitychange → visible`,
 *   - optional Supabase realtime subscriptions for the listed tables.
 *
 * All triggers are debounced into a single `onRefresh` call so a burst of
 * writes coalesces into one refetch.
 */
export function useDataSync({
  onRefresh,
  realtime,
  ignoreSources,
  debounceMs = 300,
  enabled = true,
}: UseDataSyncOptions): void {
  // Hold the latest callback in a ref so listeners stay stable across renders.
  const cbRef = useRef(onRefresh);
  useEffect(() => {
    cbRef.current = onRefresh;
  }, [onRefresh]);

  const ignoreRef = useRef<Set<string>>(new Set(ignoreSources ?? []));
  useEffect(() => {
    ignoreRef.current = new Set(ignoreSources ?? []);
  }, [ignoreSources]);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;

    const schedule = () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        try {
          cbRef.current();
        } catch (err) {
          console.error("[useDataSync] onRefresh threw", err);
        }
      }, debounceMs);
    };

    const onAriaEvent = (event: Event) => {
      const detail = (event as CustomEvent).detail as { source?: unknown } | undefined;
      const source = typeof detail?.source === "string" ? detail.source : undefined;
      if (source && ignoreRef.current.has(source)) return;
      schedule();
    };
    const onFocus = () => schedule();
    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule();
    };

    window.addEventListener(ARIA_DATA_CHANGED, onAriaEvent);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener(ARIA_DATA_CHANGED, onAriaEvent);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, debounceMs]);

  // Supabase realtime — separate effect because it depends on userId/tables.
  const userId = realtime?.userId ?? null;
  const tablesKey = (realtime?.tables ?? []).join(",");
  useEffect(() => {
    if (!enabled) return;
    if (!userId) return;
    const tables = tablesKey ? tablesKey.split(",") : [];
    if (tables.length === 0) return;

    const filter = `user_id=eq.${userId}`;
    let channel = supabase.channel(`data-sync-${userId}-${tablesKey}`);
    for (const table of tables) {
      channel = channel.on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table, filter } as never,
        (() => {
          if (timerRef.current != null) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            // Bridge realtime → in-app event bus so every feature hook
            // listening for ARIA_DATA_CHANGED (wellbeing cards, reflection,
            // mood tags, top insights, etc.) invalidates too — not just the
            // page-level bootstrap query.
            try {
              window.dispatchEvent(
                new CustomEvent(ARIA_DATA_CHANGED, { detail: { source: "realtime" } }),
              );
            } catch {
              // ignore — CustomEvent unsupported in this environment
            }
            try {
              cbRef.current();
            } catch (err) {
              console.error("[useDataSync] onRefresh threw", err);
            }
          }, debounceMs);
        }) as never,
      );
    }
    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, userId, tablesKey, debounceMs]);
}
