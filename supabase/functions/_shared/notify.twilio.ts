// SMS + WhatsApp adapters via Twilio (Lovable connector gateway).

// deno-lint-ignore-file no-explicit-any
import type { NotificationInput } from "./notify.ts";
import { agentFallbackText } from "./actions.agent.ts";
import { sanitizePhone } from "./phone.ts";

const TWILIO_GATEWAY = "https://connector-gateway.lovable.dev/twilio";

function buildText(input: NotificationInput): string {
  // Prefer explicit body, then custom_text, then context fallback.
  const explicit = (input.body ?? "").trim();
  if (explicit) return explicit.length > 480 ? `${explicit.slice(0, 477)}...` : explicit;
  const live = input.source?.custom_text?.trim();
  if (live) return live.length > 480 ? `${live.slice(0, 477)}...` : live;
  return agentFallbackText(input.source?.agent_key ?? null, input.source?.context ?? null);
}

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

async function sendVia(sb: any, input: NotificationInput, variant: "sms" | "whatsapp") {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY");
  const fromRaw =
    variant === "sms" ? Deno.env.get("TWILIO_SMS_NUMBER") : Deno.env.get("TWILIO_WHATSAPP_NUMBER");

  if (!LOVABLE_API_KEY) return fail(variant, "LOVABLE_API_KEY missing", true);
  if (!TWILIO_API_KEY) return fail(variant, "TWILIO_API_KEY missing", true);
  if (!fromRaw) return fail(variant, `${variant.toUpperCase()}_FROM_NUMBER missing`, true);

  // Prefer recipient context populated by sendNotification (audit #3) to
  // avoid re-fetching user_profiles for every channel.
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
  if (!phone) return fail(variant, "phone_required_for_channel", true);

  const From =
    variant === "whatsapp" && !fromRaw.startsWith("whatsapp:") ? `whatsapp:${fromRaw}` : fromRaw;
  const To = variant === "whatsapp" && !phone.startsWith("whatsapp:") ? `whatsapp:${phone}` : phone;
  const body = new URLSearchParams({ To, From, Body: buildText(input) });

  try {
    const res = await fetch(`${TWILIO_GATEWAY}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": TWILIO_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const j = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok) {
      // 4xx = terminal (bad number, blocked), 5xx = retry-worthy.
      const terminal = res.status >= 400 && res.status < 500;
      return fail(variant, `Twilio ${res.status}: ${j.message ?? JSON.stringify(j)}`, terminal);
    }
    return {
      status: "delivered" as const,
      provider: variant,
      provider_message_id: j.sid ?? null,
      error: null,
    };
  } catch (err) {
    return fail(variant, (err as Error).message, false);
  }
}

function fail(provider: string, error: string, terminal: boolean) {
  // `terminal=true` is honoured by _shared/notify.ts — the delivery row is
  // marked `status='terminal'` so notification-retry skips it.
  return {
    status: "failed" as const,
    provider,
    provider_message_id: null,
    error,
    terminal,
  };
}

export const sendSms = (sb: any, input: NotificationInput) => sendVia(sb, input, "sms");
export const sendWhatsApp = (sb: any, input: NotificationInput) => sendVia(sb, input, "whatsapp");
