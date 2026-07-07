/**
 * Client-side tool surface for the main agent (Aria — companion).
 *
 * Wraps the Aria actions exposed via the `app-data` edge function into
 * ElevenLabs `clientTools`. Naming uses AGENT KEY (`main_agent`), not persona.
 */
import { useMemo } from "react";
import { useReflectionTool } from "@/modules/agents/tool-sets/reflection-tool";
import { makeAgentTool, type AgentToolFn } from "@/modules/agents/makeAgentTool";

const tool = (key: string): AgentToolFn => makeAgentTool(key, { agent_key: "main_agent" });

export function useMainAgentTools(): Record<string, AgentToolFn> {
  const append_reflection = useReflectionTool("main_agent");
  return useMemo(
    () => ({
      read_user_profile: tool("read_user_profile"),
      write_user_profile: tool("write_user_profile"),
      read_user_preferences: tool("read_user_preferences"),
      write_user_preferences: tool("write_user_preferences"),
      // Canonical routine tools — backed by the agent_routines table.
      read_agent_routines: tool("read_agent_routines"),
      write_agent_routines: tool("write_agent_routines"),
      // NOTE: legacy `read_user_routines` / `write_user_routines` aliases
      // were removed from the client surface to stop the LLM from picking
      // the wrong tool. The action handlers still exist server-side for
      // one release window in case an old ElevenLabs config still calls
      // them via the webhook tool.
      read_progress_logs: tool("read_progress_logs"),
      write_progress_logs: tool("write_progress_logs"),
      append_reflection,
    }),
    [append_reflection],
  );
}
