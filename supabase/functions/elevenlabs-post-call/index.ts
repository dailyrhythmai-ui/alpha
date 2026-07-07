// deno-lint-ignore-file no-explicit-any
/**
 * ElevenLabs Post-Call Webhook
 * ---------------------------------------------------------------
 * Replaces the LLM-driven `end_agent_session` tool. ElevenLabs POSTs
 * here when any conversation ends (normal hangup, timeout, failure).
 *
 * Contract:
 *   - Auth: HMAC-SHA256 of the raw body, verified against
 *     `ELEVENLABS_WEBHOOK_SECRET`. Constant-time compare; fail closed.
 *   - Lookup: dynamic_variables.user_id (always injected by
 *     `default-agent-context.ts`) + agent_key resolved via
 *     `agent_provider_links.external_agent_id` → close the most-recent
 *     `in_progress` session for that pair.
 *   - Returns 200 on every recoverable error so ElevenLabs doesn't retry
 *     a no-op forever. Verification failures DO return 401.
 *   - Kicks `analytics-refresh` so any answers written during the call
 *     fold into the next results pass.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getAction } from "../_shared/actions.ts";
import { getReconcileSpec } from "../_shared/agent-reconcile.ts";
import { kickAnalyticsRefresh } from "../_shared/analytics/kick.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const WEBHOOK_SECRET = Deno.env.get("ELEVENLABS_WEBHOOK_SECRET") ?? "";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const RECONCILE_MODEL = "google/gemini-2.5-flash";

function admin() {
  return createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * ElevenLabs sends `ElevenLabs-Signature: t=<unix>,v0=<hex>`.
 * We sign `${timestamp}.${rawBody}` with the secret and compare to v0.
 * Older deployments may send a bare hex digest in `X-ElevenLabs-Signature`;
 * we accept either form.
 */
async function verifySignature(req: Request, rawBody: string): Promise<boolean> {
  if (!WEBHOOK_SECRET) return false;
  const header =
    req.headers.get("ElevenLabs-Signature") ??
    req.headers.get("elevenlabs-signature") ??
    req.headers.get("x-elevenlabs-signature") ??
    "";
  if (!header) return false;

  // Format 1: "t=...,v0=..."
  if (header.includes("v0=")) {
    const parts = Object.fromEntries(
      header.split(",").map((kv) => {
        const [k, v] = kv.split("=");
        return [k.trim(), (v ?? "").trim()];
      }),
    );
    const t = parts.t;
    const v0 = parts.v0;
    if (!t || !v0) return false;
    const expected = await hmacSha256Hex(WEBHOOK_SECRET, `${t}.${rawBody}`);
    return timingSafeEqual(expected, v0);
  }

  // Format 2: bare hex digest of body
  const expected = await hmacSha256Hex(WEBHOOK_SECRET, rawBody);
  return timingSafeEqual(expected, header.trim());
}

type PostCallPayload = {
  type?: string;
  data?: {
    agent_id?: string;
    conversation_id?: string;
    status?: string; // "done" | "failed" | ...
    metadata?: Record<string, unknown>;
    transcript?: Array<{ role?: string; message?: string; text?: string }>;
    conversation_initiation_client_data?: {
      dynamic_variables?: Record<string, unknown>;
    };
  };
};

function ok(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// --------------------------------------------------------------------------
// Reconciliation: extract any progress/preference data the user mentioned
// during the call that Aria didn't actually log via tool calls, and write it
// through the same handlers Aria would have used (idempotent by design).
// --------------------------------------------------------------------------

type TranscriptItem = { role?: string; message?: string; text?: string };

function buildTranscriptText(transcript: TranscriptItem[] | undefined): string {
  if (!Array.isArray(transcript)) return "";
  return transcript
    .map((t) => {
      const role = String(t?.role ?? "").toLowerCase() || "user";
      const msg = String(t?.message ?? t?.text ?? "").trim();
      if (!msg) return "";
      return `${role}: ${msg}`;
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 12_000);
}

async function extractFromTranscript(
  transcriptText: string,
  progressKeys: string[],
  preferenceKeys: string[],
): Promise<{
  progress_entries: Array<{ question_key: string; value: unknown; confidence: number }>;
  preferences: Array<{ question_key: string; answer: unknown; confidence: number }>;
} | null> {
  if (!LOVABLE_API_KEY || !transcriptText) return null;
  if (progressKeys.length === 0 && preferenceKeys.length === 0) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: RECONCILE_MODEL,
        messages: [
          {
            role: "system",
            content:
              "You read a voice-assistant transcript and extract ONLY explicit data the user reported about TODAY. " +
              "Never invent values. If the user did not clearly state a value, omit the key. " +
              "Numeric fields: prg_water_glasses (integer), prg_meals_count, prg_movement_minutes. " +
              "Free-text fields (raw user phrasing): prg_water_text, prg_meal_text, prg_activity_text, prg_reflection_summary. " +
              "prg_mood_status: one of calm|happy|focused|tired|stressed|sad|anxious|low|rough. " +
              "prg_mood_tags: array of short mood words. " +
              "prg_sleep_status / prg_wake_up_status: one of great|good|okay|poor|rough. " +
              "prg_sleep_actual / prg_wake_up_actual / prg_wind_down_actual: HH:MM 24h. " +
              "Preferences (saved settings the user EXPLICITLY asked to update): onb_wake_up_time, onb_wind_down_time, onb_sleep_time as HH:MM. " +
              "confidence is 0-1; use < 0.6 if unsure and the entry will be dropped.",
          },
          { role: "user", content: `Transcript:\n${transcriptText}` },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "report_extraction",
              description: "Report extracted progress entries and preference updates.",
              parameters: {
                type: "object",
                properties: {
                  progress_entries: progressKeys.length === 0 ? { type: "array", maxItems: 0, items: { type: "object" } } : {
                    type: "array",
                    maxItems: 20,
                    items: {
                      type: "object",
                      properties: {
                        question_key: { type: "string", enum: progressKeys },
                        value: {},
                        confidence: { type: "number", minimum: 0, maximum: 1 },
                      },
                      required: ["question_key", "value", "confidence"],
                    },
                  },
                  preferences: preferenceKeys.length === 0 ? { type: "array", maxItems: 0, items: { type: "object" } } : {
                    type: "array",
                    maxItems: 5,
                    items: {
                      type: "object",
                      properties: {
                        question_key: { type: "string", enum: preferenceKeys },
                        answer: {},
                        confidence: { type: "number", minimum: 0, maximum: 1 },
                      },
                      required: ["question_key", "answer", "confidence"],
                    },
                  },
                },
                required: ["progress_entries", "preferences"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "report_extraction" } },
        temperature: 0.1,
        max_tokens: 600,
      }),
    });
    if (!res.ok) {
      console.warn("[reconcile] gateway not ok", res.status);
      return null;
    }
    const json = await res.json();
    const raw = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.warn("[reconcile] extraction failed:", e);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function reconcileTranscript(
  sb: ReturnType<typeof admin>,
  args: {
    userId: string;
    organisationId: string;
    agentKey: string;
    transcript: TranscriptItem[] | undefined;
    conversationId: string;
  },
): Promise<void> {
  const text = buildTranscriptText(args.transcript);
  if (!text) return;

  const spec = getReconcileSpec(args.agentKey);
  if (spec.progressKeys.length === 0 && spec.preferenceKeys.length === 0) {
    // Nothing to reconcile for this agent — its writer is the source of truth.
    return;
  }

  // Skip-if-covered: per-agent. If any of this agent's `coverageTools`
  // already ran successfully in this conversation, the live path covered
  // the writes and we can skip the Lovable AI extraction.
  if (args.conversationId && spec.coverageTools.length > 0) {
    const { data: liveCalls } = await sb
      .from("agent_tool_calls")
      .select("tool_key, status")
      .eq("user_id", args.userId)
      .eq("provider_session_id", args.conversationId)
      .eq("status", "success");
    const covered = (liveCalls ?? []).some((c) =>
      spec.coverageTools.includes(String(c.tool_key)),
    );
    if (covered) {
      console.log("[reconcile] skipped: covered_by_live_calls", {
        agentKey: args.agentKey,
        conversationId: args.conversationId,
      });
      return;
    }
  }

  const extracted = await extractFromTranscript(
    text,
    spec.progressKeys,
    spec.preferenceKeys,
  );
  if (!extracted) return;

  const ctx = {
    client: sb,
    userId: args.userId,
    organisationId: args.organisationId,
    surface: "voice" as const,
    agentKey: args.agentKey,
  };

  const progressEntries = (extracted.progress_entries ?? []).filter(
    (e) => e && typeof e.question_key === "string" && e.confidence >= 0.6 && e.value !== undefined,
  );
  if (progressEntries.length) {
    const action = getAction("write_progress_logs");
    if (action) {
      try {
        const input = action.inputSchema.parse({
          source: "voice",
          entries: progressEntries.map((e) => ({
            question_key: e.question_key,
            value: e.value,
            metadata: { via_reconcile: true },
          })),
        });
        await action.handler(ctx, input);
      } catch (e) {
        console.warn("[reconcile] progress write failed:", e);
      }
    }
  }

  const prefItems = (extracted.preferences ?? []).filter(
    (p) => p && typeof p.question_key === "string" && p.confidence >= 0.7 && p.answer !== undefined,
  );
  if (prefItems.length) {
    const action = getAction("write_user_preferences");
    if (action) {
      try {
        const input = action.inputSchema.parse({
          source: "voice_reconcile",
          items: prefItems.map((p) => ({
            question_key: p.question_key,
            answer: p.answer,
            response_type: "time",
            output_target: "user_preferences",
          })),
        });
        await action.handler(ctx, input);
      } catch (e) {
        console.warn("[reconcile] preferences write failed:", e);
      }
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ error: "method_not_allowed" }, 405);

  const rawBody = await req.text();

  if (!(await verifySignature(req, rawBody))) {
    console.warn("[elevenlabs-post-call] signature verification failed");
    return ok({ error: "invalid_signature" }, 401);
  }

  let payload: PostCallPayload;
  try {
    payload = JSON.parse(rawBody) as PostCallPayload;
  } catch {
    return ok({ error: "invalid_json" }, 200);
  }

  const data = payload?.data ?? {};
  const conversationId = String(data.conversation_id ?? "");
  const externalAgentId = String(data.agent_id ?? "");
  const elStatus = String(data.status ?? "").toLowerCase();
  const dyn = data.conversation_initiation_client_data?.dynamic_variables ?? {};
  const userId = String(dyn.user_id ?? "");
  const organisationId = String(dyn.organisation_id ?? "");

  if (!externalAgentId || !userId) {
    console.warn("[elevenlabs-post-call] missing agent_id or user_id", {
      conversationId,
      externalAgentId,
      userId,
    });
    return ok({ ok: false, reason: "missing_identifiers" }, 200);
  }

  const sb = admin();

  // Resolve agent_key from the ElevenLabs agent id.
  const { data: link, error: linkErr } = await sb
    .from("agent_provider_links")
    .select("agent_key")
    .eq("provider", "elevenlabs")
    .eq("external_agent_id", externalAgentId)
    .is("organisation_id", null)
    .maybeSingle();
  if (linkErr) {
    console.error("[elevenlabs-post-call] link lookup failed:", linkErr);
    return ok({ ok: false, reason: "link_lookup_failed" }, 200);
  }
  const agentKey = link?.agent_key;
  if (!agentKey) {
    return ok({ ok: false, reason: "unknown_agent_id", externalAgentId }, 200);
  }

  // Find the most recent in_progress session for this user+agent.
  const { data: session, error: sessErr } = await sb
    .from("agent_sessions")
    .select("id, organisation_id, status")
    .eq("user_id", userId)
    .eq("agent_key", agentKey)
    .eq("status", "in_progress")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (sessErr) {
    console.error("[elevenlabs-post-call] session lookup failed:", sessErr);
    return ok({ ok: false, reason: "session_lookup_failed" }, 200);
  }

  const closeStatus = elStatus === "failed" ? "abandoned" : "completed";

  if (!session) {
    // No active session — call may have been started outside the standard
    // flow, or already closed. Nothing to do; still kick analytics so any
    // mid-call writes settle.
    if (organisationId) kickAnalyticsRefresh(userId, organisationId);
    return ok({ ok: true, action: "noop_no_active_session", agentKey, conversationId });
  }

  const { error: updErr } = await sb
    .from("agent_sessions")
    .update({
      status: closeStatus,
      ended_at: new Date().toISOString(),
      provider: "elevenlabs",
      provider_session_id: conversationId || null,
    } as never)
    .eq("id", session.id);
  if (updErr) {
    console.error("[elevenlabs-post-call] session update failed:", updErr);
    return ok({ ok: false, reason: "session_update_failed" }, 200);
  }

  kickAnalyticsRefresh(userId, session.organisation_id);

  // Self-healing pass: extract anything the user said during the call that
  // Aria forgot to log. Idempotent — progress_logs upserts by
  // (user_id, question_key, log_date); preferences upserts by
  // (user_id, question_key). Failure here MUST NOT fail the webhook.
  try {
    await reconcileTranscript(sb, {
      userId,
      organisationId: session.organisation_id,
      agentKey,
      transcript: data.transcript,
      conversationId,
    });
  } catch (err) {
    console.error("[elevenlabs-post-call] reconcile failed:", err);
  }

  return ok({
    ok: true,
    action: "session_closed",
    sessionId: session.id,
    closeStatus,
    agentKey,
    conversationId,
  });
});