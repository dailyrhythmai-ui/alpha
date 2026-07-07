/**
 * Client-side tool surface for the Support agent.
 *
 * Routed through the `app-data` ACTIONS registry — same single-dispatcher
 * pattern as the main agent. This gives us:
 *   - JWT-scoped writes via the same edge function
 *   - Automatic `agent_tool_calls` audit logging
 *   - Free `support:updated` window event for in-tab live refresh
 */
import { useMemo } from "react";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "support_agent" });

export function useSupportAgentTools(): Record<string, AgentToolFn> {
  return useMemo(
    () => ({
      read_agent_questions: tool("read_agent_questions"),
      // `end_agent_session` is intentionally removed from the LLM surface.
      // Sessions are now closed by the `elevenlabs-post-call` webhook for
      // every channel (voice/in-app/SMS/WhatsApp).

      // Profile + preferences — Support shares Aria's write authority over
      // user_profiles, and every agent can read/write user_preferences.
      read_user_profile: tool("read_user_profile"),
      write_user_profile: tool("write_user_profile"),
      read_user_preferences: tool("read_user_preferences"),
      write_user_preferences: tool("write_user_preferences"),

      // Progress logs — same writer Aria uses. This is the ONLY write
      // path the support agent needs: numeric keys (mood, water glasses,
      // etc.) overwrite per-day; free-text keys (`prg_*_text`,
      // `prg_reflection_summary`) auto-append with an `[aria HH:MM]` tag
      // inside the handler (see `actions.ts` write_progress_logs).
      // No separate `append_reflection` tool is needed.
      read_progress_logs: tool("read_progress_logs"),
      write_progress_logs: tool("write_progress_logs"),
    }),
    [],
  );
}
