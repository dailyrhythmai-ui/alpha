import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { throwSupabaseError } from "@/server/features/errors";

const SubmitInput = z.object({
  category: z.string().trim().min(1).max(64).optional(),
  body: z.string().trim().min(1).max(4000),
  metadata: z.record(z.string(), z.unknown()).optional(),
  feedback_type: z
    .enum(["bug", "suggestion", "praise", "question", "confusion", "other"])
    .optional(),
  severity: z.enum(["low", "medium", "high", "blocker"]).optional(),
  specific_feature: z.string().trim().max(200).optional(),
  expected_vs_actual: z.string().trim().max(1000).optional(),
  context: z
    .object({
      route: z.string().max(500).optional(),
      viewport: z
        .object({ w: z.number().int().nonnegative(), h: z.number().int().nonnegative() })
        .optional(),
      user_agent: z.string().max(500).optional(),
      app_version: z.string().max(100).optional(),
    })
    .optional(),
});

type Sentiment = "positive" | "neutral" | "negative";

function parseSentiment(value: unknown): Sentiment {
  return value === "positive" || value === "negative" ? value : "neutral";
}

function derivePlatform(ua: string | undefined): string {
  if (!ua) return "other";
  const s = ua.toLowerCase();
  if (/iphone|ipad|ipod/.test(s)) return "ios";
  if (/android/.test(s)) return "android";
  if (/mac os x/.test(s)) return "macos";
  if (/windows/.test(s)) return "windows";
  if (/linux/.test(s)) return "linux";
  return "other";
}

export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SubmitInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const organisationId = await getCurrentOrganisationId();
    const meta = (data.metadata ?? {}) as Record<string, unknown>;
    const sentiment = parseSentiment(meta.sentiment);
    const source = meta.source === "voice" ? "voice" : "text";

    // Auto-enrich with profile + tier + recent agent sessions.
    const [profileRes, subRes, sessionsRes] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("locale,timezone")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("user_subscriptions")
        .select("tier")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("agent_sessions")
        .select("id")
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
        .limit(3),
    ]);

    const ctx = data.context ?? {};
    const enrichedMeta: Record<string, unknown> = {
      ...meta,
      source,
      sentiment,
      ...(data.feedback_type ? { feedback_type: data.feedback_type } : {}),
      ...(data.severity ? { severity: data.severity } : {}),
      ...(data.specific_feature ? { specific_feature: data.specific_feature } : {}),
      ...(data.expected_vs_actual ? { expected_vs_actual: data.expected_vs_actual } : {}),
      ...(ctx.route ? { route: ctx.route } : {}),
      ...(ctx.viewport ? { viewport: ctx.viewport } : {}),
      ...(ctx.user_agent ? { user_agent: ctx.user_agent, platform: derivePlatform(ctx.user_agent) } : {}),
      ...(ctx.app_version ? { app_version: ctx.app_version } : {}),
      ...(profileRes.data?.locale ? { locale: profileRes.data.locale } : {}),
      ...(profileRes.data?.timezone ? { timezone: profileRes.data.timezone } : {}),
      ...(subRes.data?.tier ? { tier: subRes.data.tier } : {}),
      ...(sessionsRes.data?.length
        ? { last_agent_session_ids: sessionsRes.data.map((r) => r.id) }
        : {}),
    };

    const { error, data: row } = await supabase
      .from("user_feedback")
      .insert([
        {
          user_id: userId,
          organisation_id: organisationId,
          category: data.category ?? "general",
          body: data.body,
          sentiment,
          source,
          metadata: enrichedMeta as never,
        },
      ])
      .select("id")
      .single();

    if (error) throwSupabaseError(error, "feedback_insert");
    return { id: row.id, sentiment };
  });

const SentimentInput = z.object({ text: z.string().min(1).max(8000) });

export const classifyFeedbackSentiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SentimentInput.parse(input))
  .handler(async ({ data }): Promise<{ sentiment: Sentiment }> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { sentiment: "neutral" };

    try {
      const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash-lite",
          messages: [
            {
              role: "system",
              content:
                "You classify product feedback sentiment. Always call the classify_sentiment tool exactly once.",
            },
            { role: "user", content: data.text },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "classify_sentiment",
                description: "Return the overall sentiment of the feedback.",
                parameters: {
                  type: "object",
                  properties: {
                    sentiment: {
                      type: "string",
                      enum: ["positive", "neutral", "negative"],
                    },
                  },
                  required: ["sentiment"],
                  additionalProperties: false,
                },
              },
            },
          ],
          tool_choice: { type: "function", function: { name: "classify_sentiment" } },
        }),
      });

      if (!resp.ok) return { sentiment: "neutral" };
      const json = (await resp.json()) as {
        choices?: Array<{
          message?: { tool_calls?: Array<{ function?: { arguments?: string } }> };
        }>;
      };
      const argStr = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
      if (!argStr) return { sentiment: "neutral" };
      const parsed = JSON.parse(argStr) as { sentiment?: string };
      return { sentiment: parseSentiment(parsed.sentiment) };
    } catch (e) {
      console.error("[classifyFeedbackSentiment] failed", e);
      return { sentiment: "neutral" };
    }
  });
