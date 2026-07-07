/**
 * AI calorie estimation for the in-card meal / activity loggers.
 *
 * - estimateMealKcal({ text }) — "pasta and salad" → { kcal, items[], confidence }
 * - estimateActivityKcal({ text, weightKg? }) — "30 min walk" →
 *   { minutes, kcal, type, confidence }
 *
 * Uses the existing analytics LLM client (Lovable AI Gateway, tool-calling
 * for structured JSON). Default model: google/gemini-3-flash-preview.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callLLMStructured } from "@/server/lib/llm-client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const MODEL = "google/gemini-3-flash-preview";

const mealSchema = z.object({
  text: z.string().trim().min(1).max(500),
});

const activitySchema = z.object({
  text: z.string().trim().min(1).max(500),
  weightKg: z.number().positive().max(400).nullable().optional(),
});

export const estimateMealKcal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => mealSchema.parse(input))
  .handler(async ({ data }) => {
    const result = await callLLMStructured({
      model: MODEL,
      systemPrompt:
        "You estimate the calories of a described meal. Be realistic for typical UK portions. " +
        "Return one integer kcal value, a short list of items, and a 0-1 confidence. " +
        "If the description is too vague (e.g. 'food', 'lunch'), set confidence below 0.4.",
      userMessage: `Meal: "${data.text}"`,
      tool: {
        name: "report_meal_kcal",
        description: "Return the estimated kcal for the described meal.",
        parameters: {
          type: "object",
          properties: {
            kcal: { type: "integer", minimum: 0, maximum: 5000 },
            items: {
              type: "array",
              items: { type: "string", maxLength: 80 },
              maxItems: 12,
            },
            confidence: { type: "number", minimum: 0, maximum: 1 },
          },
          required: ["kcal", "items", "confidence"],
          additionalProperties: false,
        },
      },
      temperature: 0.2,
      maxTokens: 300,
    });
    const args = result.args as {
      kcal?: number;
      items?: string[];
      confidence?: number;
    };
    return {
      kcal: Math.max(0, Math.round(Number(args.kcal ?? 0))),
      items: Array.isArray(args.items) ? args.items.slice(0, 12) : [],
      confidence: clamp01(Number(args.confidence ?? 0.5)),
    };
  });

export const estimateActivityKcal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => activitySchema.parse(input))
  .handler(async ({ data, context }) => {
    let weightKg = data.weightKg ?? null;
    if (weightKg == null) {
      const { data: profile } = await supabaseAdmin
        .from("user_profiles")
        .select("weight_kg")
        .eq("user_id", context.userId)
        .maybeSingle();
      const w = profile?.weight_kg as number | null | undefined;
      if (typeof w === "number" && w > 0) weightKg = w;
    }
    const weightHint = weightKg
      ? `User weight: ${Math.round(weightKg)} kg.`
      : "User weight unknown, assume an average adult of 70 kg.";

    const result = await callLLMStructured({
      model: MODEL,
      systemPrompt:
        "You estimate calorie burn and duration for a described physical activity. " +
        weightHint +
        " Use METs to derive kcal. Return: minutes (integer), kcal (integer), " +
        "type (one short label like 'walk' / 'run' / 'cycle' / 'gym' / 'yoga' / 'swim' / 'other'), " +
        "and a 0-1 confidence. If duration isn't stated, infer a reasonable default and lower the confidence.",
      userMessage: `Activity: "${data.text}"`,
      tool: {
        name: "report_activity",
        description: "Return estimated minutes + kcal for the activity.",
        parameters: {
          type: "object",
          properties: {
            minutes: { type: "integer", minimum: 0, maximum: 1440 },
            kcal: { type: "integer", minimum: 0, maximum: 5000 },
            type: { type: "string", maxLength: 32 },
            confidence: { type: "number", minimum: 0, maximum: 1 },
          },
          required: ["minutes", "kcal", "type", "confidence"],
          additionalProperties: false,
        },
      },
      temperature: 0.2,
      maxTokens: 200,
    });
    const args = result.args as {
      minutes?: number;
      kcal?: number;
      type?: string;
      confidence?: number;
    };
    return {
      minutes: Math.max(0, Math.round(Number(args.minutes ?? 0))),
      kcal: Math.max(0, Math.round(Number(args.kcal ?? 0))),
      type: typeof args.type === "string" ? args.type.slice(0, 32) : "other",
      confidence: clamp01(Number(args.confidence ?? 0.5)),
    };
  });

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}
