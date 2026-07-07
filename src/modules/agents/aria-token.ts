/**
 * Mints an ElevenLabs WebRTC conversation token for a given agent_key.
 * Backed by the `elevenlabs-conversation-token` edge function so both web
 * and Expo can use the same endpoint.
 */
import { supabase } from "@/integrations/supabase/client";

export interface AgentTokenResult {
  conversationToken?: string;
  signedUrl?: string;
  agentKey: string;
}

export async function mintAgentToken(
  agent_key: string,
  mode: "voice" | "text" = "voice",
): Promise<AgentTokenResult> {
  const { data, error } = await supabase.functions.invoke("elevenlabs-conversation-token", {
    body: { agent_key, mode },
  });
  if (error) throw error;
  if (!data?.conversationToken && !data?.signedUrl) {
    throw new Error("No conversation token returned");
  }
  return data as AgentTokenResult;
}
