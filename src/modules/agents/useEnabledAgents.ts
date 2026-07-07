import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getEnabledAgentKeys } from "@/server/agents/agents.functions";

let cachedKeys: string[] | null = null;
let inflight: Promise<string[] | null> | null = null;

/**
 * Loads enabled agent keys, but ONLY caches a successful response.
 * If there's no session yet, or the server fn fails, we return `null`
 * so the UI keeps showing the loading state instead of caching an
 * empty list that would hide Aria / Analytics until a hard refresh.
 */
async function loadEnabledAgents(): Promise<string[] | null> {
  if (cachedKeys) return cachedKeys;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return null;
      const res = await callAuthedServerFn(getEnabledAgentKeys);
      if (!Array.isArray(res)) return null;
      cachedKeys = res;
      return res;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Returns the set of agent keys whose admin status is "active".
 *
 * Initial value is `null` (loading). UI should treat null as "don't render
 * agent-only entry points yet" to avoid flashing CTAs for disabled agents.
 */
export function useEnabledAgents(): {
  enabledAgents: Set<string> | null;
  isAgentEnabled: (key: string) => boolean;
} {
  const [keys, setKeys] = useState<string[] | null>(cachedKeys);

  useEffect(() => {
    let cancelled = false;

    const attempt = () => {
      loadEnabledAgents().then((next) => {
        if (cancelled) return;
        if (next) setKeys(next);
      });
    };

    attempt();

    // Retry once the session arrives (covers the post-login race where
    // the first call ran before Supabase restored the session).
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        if (!cachedKeys) attempt();
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const enabledAgents = Array.isArray(keys) ? new Set(keys) : null;
  return {
    enabledAgents,
    isAgentEnabled: (key: string) => (enabledAgents ? enabledAgents.has(key) : false),
  };
}
