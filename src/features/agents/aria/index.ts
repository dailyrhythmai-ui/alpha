/**
 * Aria client wrappers — typed callers of the eight Aria actions exposed
 * via the `app-data` edge function.
 *
 * Use these from UI / hook code that needs to call an Aria tool directly
 * (outside of an ElevenLabs voice session).
 */
import { callAppTool } from "@/modules/agents/app-client";

export const read_user_profile = (params?: Record<string, unknown>) =>
  callAppTool("read_user_profile", params);
export const write_user_profile = (params: Record<string, unknown>) =>
  callAppTool("write_user_profile", params);
export const read_user_preferences = (params?: Record<string, unknown>) =>
  callAppTool("read_user_preferences", params);
export const write_user_preferences = (params: Record<string, unknown>) =>
  callAppTool("write_user_preferences", params);
// Canonical routine tools — backed by the agent_routines table.
export const read_agent_routines = (params?: Record<string, unknown>) =>
  callAppTool("read_agent_routines", params);
export const write_agent_routines = (params: Record<string, unknown>) =>
  callAppTool("write_agent_routines", params);
/** @deprecated LEGACY name — kept for ElevenLabs compatibility. Backed by agent_routines; no user_routines table exists. Use read_agent_routines. */
export const read_user_routines = (params?: Record<string, unknown>) =>
  callAppTool("read_user_routines", params);
/** @deprecated LEGACY name — kept for ElevenLabs compatibility. Backed by agent_routines; no user_routines table exists. Use write_agent_routines. */
export const write_user_routines = (params: Record<string, unknown>) =>
  callAppTool("write_user_routines", params);
export const read_progress_logs = (params?: Record<string, unknown>) =>
  callAppTool("read_progress_logs", params);
export const write_progress_logs = (params: Record<string, unknown>) =>
  callAppTool("write_progress_logs", params);
