/**
 * Thin client wrapper around the `app-data` edge function.
 *
 * One dispatcher = one transport surface for both the web app and (later) the
 * Expo mobile app. Adding a new tool requires no client changes — just add a
 * new entry in supabase/functions/_shared/actions.ts.
 */
import { supabase } from "@/integrations/supabase/client";
import { notifyDataChanged } from "@/lib/events";

export interface CallAppToolOpts {
  /**
   * Agent key to attribute the call to (e.g. "meditation_agent"). Forwarded
   * to the `app-data` edge function so the action handler can read it from
   * `ctx.agentKey` (used by `append_reflection` to tag the journal entry,
   * and by audit logs). Defaults server-side to "support_agent" for
   * back-compat.
   */
  agent_key?: string;
}
export async function callAppTool<T = unknown>(
  tool_key: string,
  params: Record<string, unknown> = {},
  opts: CallAppToolOpts = {},
): Promise<T> {
  // The Supabase auth lock can momentarily abort an in-flight invoke when
  // multiple concurrent calls fire on page load (`Lock broken by another
  // request with the 'steal' option.`). Retry once after a tick so the
  // first card to mount doesn't lose to the others.
  let data: unknown = null;
  let error: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await supabase.functions.invoke("app-data", {
      body: { tool_key, params, agent_key: opts.agent_key },
    });
    data = result.data;
    error = result.error;
    if (!error) break;
    const e = error as { name?: string; message?: string; context?: { message?: string } };
    const isLockRace =
      e?.name === "FunctionsFetchError" ||
      /Failed to send a request/i.test(e?.message ?? "") ||
      /Lock (broken|was released)/i.test(e?.context?.message ?? "");
    if (!isLockRace) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  if (error) throw error;
  if (data && typeof data === "object" && "error" in data) {
    const d = data as { error?: string; message?: string };
    throw new Error(d.message || d.error || "Unknown error");
  }
  // Notify in-tab AND cross-tab listeners (Home / Progress / Profile) when
  // voice/agent writes happen so the UI reflects the latest value without a
  // refresh. notifyDataChanged also dispatches the legacy
  // `progress:updated` / `support:updated` events for back-compat.
  if (
    tool_key === "write_progress_logs" ||
    tool_key === "write_wellbeing_answers" ||
    tool_key === "append_reflection"
  ) {
    notifyDataChanged({ source: "agent_voice", tool_key });
  }
  return data as T;
}
