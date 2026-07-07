// deno-lint-ignore-file no-explicit-any
/**
 * AI estimators for Aria's free-form wellbeing logs.
 *
 * Mirrors the TanStack-side estimators in
 * `src/server/features/wellbeing/estimate.functions.ts` but lives in the
 * Deno edge runtime so `write_progress_logs` can enrich entries before
 * inserting them into `progress_logs`.
 *
 * Uses the Lovable AI Gateway with tool-calling for structured JSON. Same
 * pattern as `analytics/llm-insights.ts`. All functions are best-effort —
 * on failure they return `null` and the caller falls back to storing the
 * raw text without numeric enrichment.
 */

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-2.5-flash";

export interface MealEstimate {
  kcal: number;
  items: string[];
  confidence: number;
  model: string;
}

export interface ActivityEstimate {
  minutes: number;
  kcal: number;
  type: string;
  confidence: number;
  model: string;
}

export interface WaterEstimate {
  glasses: number;
  confidence: number;
  model: string;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

async function callTool(args: {
  system: string;
  user: string;
  tool: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
  temperature?: number;
  maxTokens?: number;
}): Promise<Record<string, unknown> | null> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return null;
  try {
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          { role: "system", content: args.system },
          { role: "user", content: args.user },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: args.tool.name,
              description: args.tool.description,
              parameters: args.tool.parameters,
            },
          },
        ],
        tool_choice: {
          type: "function",
          function: { name: args.tool.name },
        },
        temperature: args.temperature ?? 0.2,
        max_tokens: args.maxTokens ?? 300,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const raw = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function estimateMealKcal(text: string): Promise<MealEstimate | null> {
  const args = await callTool({
    system:
      "You estimate the calories of a described meal. Be realistic for typical UK portions. " +
      "Return one integer kcal value, a short list of items, and a 0-1 confidence. " +
      "If the description is too vague (e.g. 'food', 'lunch'), set confidence below 0.4.",
    user: `Meal: "${text}"`,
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
    maxTokens: 300,
  });
  if (!args) return null;
  const kcal = Math.max(0, Math.round(Number((args as any).kcal ?? 0)));
  const items = Array.isArray((args as any).items)
    ? ((args as any).items as unknown[])
        .filter((s): s is string => typeof s === "string")
        .slice(0, 12)
    : [];
  return {
    kcal,
    items,
    confidence: clamp01(Number((args as any).confidence ?? 0.5)),
    model: DEFAULT_MODEL,
  };
}

export async function estimateActivityKcal(
  text: string,
  weightKg?: number | null,
): Promise<ActivityEstimate | null> {
  const weightHint =
    weightKg && weightKg > 0
      ? `User weight: ${Math.round(weightKg)} kg.`
      : "User weight unknown — assume an average adult of 70 kg.";
  const args = await callTool({
    system:
      "You estimate calorie burn and duration for a described physical activity. " +
      weightHint +
      " Use METs to derive kcal. Return: minutes (integer), kcal (integer), " +
      "type (one short label like 'walk' / 'run' / 'cycle' / 'gym' / 'yoga' / 'swim' / 'other'), " +
      "and a 0-1 confidence. If duration isn't stated, infer a reasonable default and lower the confidence.",
    user: `Activity: "${text}"`,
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
    maxTokens: 200,
  });
  if (!args) return null;
  return {
    minutes: Math.max(0, Math.round(Number((args as any).minutes ?? 0))),
    kcal: Math.max(0, Math.round(Number((args as any).kcal ?? 0))),
    type:
      typeof (args as any).type === "string"
        ? ((args as any).type as string).slice(0, 32)
        : "other",
    confidence: clamp01(Number((args as any).confidence ?? 0.5)),
    model: DEFAULT_MODEL,
  };
}

export async function estimateWaterGlasses(text: string): Promise<WaterEstimate | null> {
  const args = await callTool({
    system:
      "You convert a free-form water intake description into a glass count. " +
      "Standard glass = 250 ml. Conversions: 'a water bottle' = 500 ml = 2 glasses; " +
      "'a small bottle' = 330 ml ≈ 1 glass; 'a large bottle' = 750 ml ≈ 3 glasses; " +
      "'a cup' = 1 glass; 'a sip' = 0 glasses (round down). " +
      "Return an integer glass count and a 0-1 confidence. " +
      "If the description is ambiguous, pick the most likely value and lower the confidence.",
    user: `Water intake: "${text}"`,
    tool: {
      name: "report_water_glasses",
      description: "Return the estimated glass count for the described water intake.",
      parameters: {
        type: "object",
        properties: {
          glasses: { type: "integer", minimum: 0, maximum: 30 },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["glasses", "confidence"],
        additionalProperties: false,
      },
    },
    maxTokens: 100,
  });
  if (!args) return null;
  return {
    glasses: Math.max(0, Math.round(Number((args as any).glasses ?? 0))),
    confidence: clamp01(Number((args as any).confidence ?? 0.5)),
    model: DEFAULT_MODEL,
  };
}