/**
 * Client-side tool surface for the analytics agent (Archie).
 * Read-only — surfaces patterns, never mutates user data.
 */
import { useMemo } from "react";
import { callAppTool } from "@/modules/agents/app-client";

type ToolFn = (params?: Record<string, unknown>) => Promise<string>;

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value ?? { ok: true });
  } catch {
    return JSON.stringify({ ok: false, error: "serialise_failed" });
  }
}

function tool(tool_key: string): ToolFn {
  return async (params: Record<string, unknown> = {}) => {
    try {
      const out = await callAppTool(tool_key, params);
      return safeStringify(out);
    } catch (e) {
      return JSON.stringify({
        ok: false,
        error: e instanceof Error ? e.message : "tool_failed",
      });
    }
  };
}

export function useAnalyticsAgentTools(): Record<string, ToolFn> {
  return useMemo(
    () => ({
      read_analytics_insights: tool("read_analytics_insights"),
      read_analytics_observations: tool("read_analytics_observations"),
      read_analytics_results: tool("read_analytics_results"),
    }),
    [],
  );
}
