/**
 * Lovable AI Gateway client for the analytics narrative layer.
 * Server-only. Non-streaming. Uses tool-calling for structured output.
 */

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export class LLMRateLimitError extends Error {
  constructor() {
    super("llm_rate_limited");
    this.name = "LLMRateLimitError";
  }
}
export class LLMPaymentRequiredError extends Error {
  constructor() {
    super("llm_payment_required");
    this.name = "LLMPaymentRequiredError";
  }
}
export class LLMGatewayError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "LLMGatewayError";
  }
}

export interface LLMToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LLMCallParams {
  model: string;
  systemPrompt: string;
  userMessage: string;
  tool: LLMToolSchema;
  temperature?: number | null;
  maxTokens?: number | null;
}

export interface LLMCallResult {
  args: Record<string, unknown>;
  raw: unknown;
  usage: Record<string, unknown> | null;
  latencyMs: number;
}

export async function callLLMStructured(params: LLMCallParams): Promise<LLMCallResult> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new LLMGatewayError(500, "LOVABLE_API_KEY not configured");

  const body: Record<string, unknown> = {
    model: params.model,
    messages: [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userMessage },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: params.tool.name,
          description: params.tool.description,
          parameters: params.tool.parameters,
        },
      },
    ],
    tool_choice: { type: "function", function: { name: params.tool.name } },
  };
  if (params.temperature != null) body.temperature = params.temperature;
  if (params.maxTokens != null) body.max_tokens = params.maxTokens;

  const started = Date.now();
  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429) throw new LLMRateLimitError();
  if (res.status === 402) throw new LLMPaymentRequiredError();
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new LLMGatewayError(res.status, text || `gateway_status_${res.status}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{
      message?: {
        tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
      };
    }>;
    usage?: Record<string, unknown>;
  };

  const call = json.choices?.[0]?.message?.tool_calls?.[0];
  const argsRaw = call?.function?.arguments ?? "";
  let args: Record<string, unknown> = {};
  try {
    args = argsRaw ? (JSON.parse(argsRaw) as Record<string, unknown>) : {};
  } catch {
    throw new LLMGatewayError(500, "llm_returned_invalid_json");
  }

  return {
    args,
    raw: json,
    usage: json.usage ?? null,
    latencyMs: Date.now() - started,
  };
}
