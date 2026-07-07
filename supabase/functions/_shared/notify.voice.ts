// Voice adapter — ElevenLabs outbound call via Twilio.

// deno-lint-ignore-file no-explicit-any
import type { NotificationInput } from "./notify.ts";
import { buildWakeVars, EMPTY_WAKE_VARS } from "./wake-vars.ts";
import { sanitizePhone } from "./phone.ts";

async function loadPhone(sb: any, userId: string): Promise<string | null> {
  const { data } = await sb
    .from("user_profiles")
    .select("phone_number")
    .eq("user_id", userId)
    .maybeSingle();
  try {
    return sanitizePhone(data?.phone_number ?? null);
  } catch {
    return null;
  }
}

async function loadFirstName(sb: any, userId: string): Promise<string> {
  const { data } = await sb
    .from("user_profiles")
    .select("first_name")
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.first_name as string) ?? "";
}

async function loadProviderLink(sb: any, agentKey: string) {
  const { data } = await sb
    .from("agent_provider_links")
    .select("external_agent_id, external_phone_number_id")
    .eq("agent_key", agentKey)
    .eq("provider", "elevenlabs")
    .eq("status", "active")
    .maybeSingle();
  return {
    agent_id: (data?.external_agent_id as string) ?? null,
    phone_number_id: (data?.external_phone_number_id as string) ?? null,
  };
}

function fail(error: string) {
  return { status: "failed" as const, provider: "voice", provider_message_id: null, error };
}

export async function sendVoice(sb: any, input: NotificationInput) {
  const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");
  if (!ELEVENLABS_API_KEY) return fail("ELEVENLABS_API_KEY missing");

  const agentKey = input.source?.agent_key;
  if (!agentKey) return fail("voice_requires_agent_key");

  const link = await loadProviderLink(sb, agentKey);
  if (!link.agent_id)
    return fail(`agent_provider_links.external_agent_id missing for agent_key=${agentKey}`);
  if (!link.phone_number_id)
    return fail(`agent_provider_links.external_phone_number_id missing for agent_key=${agentKey}`);

  // Prefer pre-resolved recipient context (audit #3).
  let phone: string | null = null;
  if (input.recipient && "phone" in input.recipient) {
    try {
      phone = sanitizePhone(input.recipient.phone ?? null);
    } catch {
      phone = null;
    }
  } else {
    phone = await loadPhone(sb, input.user_id);
  }
  if (!phone) return fail("phone_required_for_channel");

  const firstName =
    input.recipient?.first_name != null
      ? input.recipient.first_name
      : await loadFirstName(sb, input.user_id);

  // Per-agent context blocks. Today only Dawn (wake_up_agent) gets the wake
  // vars; other agents receive empty defaults so the dashboard variable list
  // never errors with "missing required dynamic variables".
  const wakeVars = agentKey === "wake_up_agent"
    ? await buildWakeVars(sb, input.user_id)
    : EMPTY_WAKE_VARS;

  const payload = {
    agent_id: link.agent_id,
    agent_phone_number_id: link.phone_number_id,
    to_number: phone,
    conversation_initiation_client_data: {
      type: "conversation_initiation_client_data",
      dynamic_variables: {
        user_id: input.user_id,
        organisation_id: input.organisation_id,
        first_name: firstName,
        agent_key: agentKey,
        routine_key: input.source?.routine_key ?? "",
        context: input.source?.context ?? "general",
        custom_text: input.source?.custom_text ?? "",
        context_key: input.source?.context_key ?? "",
        channel: "voice",
        ...wakeVars,
      },
    },
  };

  try {
    const res = await fetch("https://api.elevenlabs.io/v1/convai/twilio/outbound-call", {
      method: "POST",
      headers: { "xi-api-key": ELEVENLABS_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const txt = await res.text();
    let j: any = {};
    try {
      j = txt ? JSON.parse(txt) : {};
    } catch {
      /* keep */
    }
    if (!res.ok) {
      const d = j.detail;
      const detail =
        typeof d === "string"
          ? d
          : Array.isArray(d)
            ? d.map((e: any) => e.msg ?? JSON.stringify(e)).join("; ")
            : (d?.message ?? d?.code ?? JSON.stringify(d ?? {}));
      return fail(`ElevenLabs ${res.status}: ${j.message ?? detail ?? txt.slice(0, 300)}`);
    }
    return {
      status: "delivered" as const,
      provider: "voice",
      provider_message_id: j.call_id ?? j.conversation_id ?? j.callSid ?? null,
      error: null,
    };
  } catch (err) {
    return fail((err as Error).message);
  }
}
