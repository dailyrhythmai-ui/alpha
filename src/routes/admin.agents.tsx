import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppButton } from "@/design-system";
import { getOnboardingVoiceDebug } from "@/server/agents/onboarding-voice-debug.functions";
import { AGENT_REGISTRY, AGENT_IDS } from "@/modules/agents/registry";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";

export const Route = createFileRoute("/admin/agents")({
  component: AdminAgentsPage,
});

interface DebugPayload {
  agentKey: string;
  externalAgentId: string;
  provider: string;
  clientToolName: string;
  dynamicVariables: Record<string, string>;
}

const SYSTEM_PROMPT_TEMPLATE = `You are Aria, a warm voice guide helping a new user set up their Daily Rhythm.

The user's app id is {{user_id}} (organisation {{organisation_id}}). Their first name is "{{first_name}}", if that is empty, ask their name first.

Goal: in one short, natural conversation, collect the answers below, confirm them out loud, then call the client tool \`write_onboarding\` exactly ONCE with the canonical JSON. After the tool returns, end the call, the app will show the user a review screen.

# How to ask
- Speak conversationally, one question at a time. Don't read out internal keys.
- Skip anything the user declines. Every field is optional except a name.
- For times, accept natural phrasing ("around seven") and convert to "HH:mm" (24h).
- For phone numbers, ask in the user's local format and convert to E.164 ("+447700900123").
- If a routine channel is sms / whatsapp / voice, you MUST also collect the phone number.

# Fields to collect (key → allowed values)

## About them
- onb_first_name → free text
- onb_wake_up_time → "HH:mm"
- onb_work_start_time → "HH:mm"

## Hydration
- onb_hydration_support_enabled → true | false
- onb_hydration_frequency → "1_hour" | "2_hours" | "3_hours" | "4_hours" | "6_hours" | "12_hours"

## Nutrition
- onb_nutrition_support_enabled → true | false
- onb_nutrition_support → "more_vegetables" | "less_carbohydrates" | "less_sugar" | "more_protein" | "smaller_portions" | "eat_less_junk"

## Activity
- onb_activity_support_enabled → true | false
- onb_activity_support → "stay_active" | "gain_weight" | "lose_weight"

## Stress & sleep
- onb_stress_time_of_day → free text (e.g. "morning", "after work", "before bed")
- onb_wind_down_time → "HH:mm"
- onb_sleep_time → "HH:mm"

## Daily support routine (one check-in per day from the support agent)
- onb_support_agent_enabled → true | false
- onb_support_agent_channel → "in_app" | "sms" | "whatsapp" | "voice"
- onb_support_agent_phone → E.164 string, REQUIRED when channel is sms/whatsapp/voice
- onb_support_agent_time → "HH:mm" (when to reach out)
- onb_support_agent_support_type → one of:
    - "general"     → catch up on today's missing logs and a quick check-in
    - "custom"      → user wants to describe their own focus / topic
    - "reflection"  → end-of-day reflection: what went well, what didn't, what's next
- onb_support_agent_custom_prompt → free text (1-3 sentences). ONLY send when support_type is "custom".

# Submitting
When you have everything, call:

write_onboarding({
  "answers": {
    "onb_first_name": "...",
    "...": "..."
  }
})

Only include keys the user actually answered. After the tool returns ok, say a short goodbye and end the call.`;

const EXTRACTION_SCHEMA_PROMPT = `Extract the user's onboarding answers from the conversation.

Return valid JSON only.

Use this shape:

{
  "answers": {
    "onb_first_name": string | null,
    "onb_wake_up_time": "HH:mm" | null,
    "onb_work_start_time": "HH:mm" | null,
    "onb_hydration_support_enabled": boolean | null,
    "onb_hydration_frequency": "1_hour" | "2_hours" | "3_hours" | "4_hours" | "6_hours" | "12_hours" | null,
    "onb_nutrition_support_enabled": boolean | null,
    "onb_nutrition_support": "more_vegetables" | "less_carbohydrates" | "less_sugar" | "more_protein" | "smaller_portions" | "eat_less_junk" | null,
    "onb_activity_support_enabled": boolean | null,
    "onb_activity_support": "stay_active" | "gain_weight" | "lose_weight" | null,
    "onb_stress_time_of_day": string | null,
    "onb_wind_down_time": "HH:mm" | null,
    "onb_sleep_time": "HH:mm" | null,
    "onb_support_agent_enabled": boolean | null,
    "onb_support_agent_channel": "in_app" | "sms" | "whatsapp" | "voice" | null,
    "onb_support_agent_phone": string | null,
    "onb_support_agent_time": "HH:mm" | null,
    "onb_support_agent_support_type": "general" | "custom" | "reflection" | null,
    "onb_support_agent_custom_prompt": string | null
  }
}`;

function CopyBtn({ text, label }: { text: string; label?: string }) {
  return (
    <AppButton
      size="sm"
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success(label ? `${label} copied` : "Copied");
        } catch {
          toast.error("Could not copy");
        }
      }}
    >
      Copy
    </AppButton>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="mt-0.5 break-all font-mono text-xs text-foreground">
          {value || <span className="italic text-muted-foreground/60">(empty)</span>}
        </div>
      </div>
      <CopyBtn text={value} label={label} />
    </div>
  );
}

function AdminAgentsPage() {
  const [data, setData] = useState<DebugPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { enabledAgents } = useEnabledAgents();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = (await getOnboardingVoiceDebug()) as DebugPayload;
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dynamicVarsJson = data ? JSON.stringify(data.dynamicVariables, null, 2) : "";
  const toolSchema = JSON.stringify(
    {
      name: "write_onboarding",
      description:
        "Call once at the end of onboarding with all collected answers. The app saves them, shows the review screen, and ends the call.",
      parameters: {
        type: "object",
        properties: {
          answers: {
            type: "object",
            description:
              "Map of question_key → answer. Only include keys the user actually answered.",
            additionalProperties: true,
          },
        },
        required: ["answers"],
      },
    },
    null,
    2,
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Onboarding voice agent</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Debug view for the Aria onboarding agent. Use this to verify what we send to ElevenLabs
          before starting a real session.
        </p>
      </header>

      <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
        <h2 className="text-sm font-semibold">Agents & features</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Each agent owns one feature in the app. Toggle availability with{" "}
          <code className="font-mono">agents.status</code>.
        </p>
        <ul className="mt-3 divide-y divide-border/40">
          {AGENT_IDS.map((id) => {
            const a = AGENT_REGISTRY[id];
            const active = enabledAgents ? enabledAgents.has(id) : null;
            return (
              <li key={id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold capitalize">{a.displayName}</span>
                      <span className="text-[11px] text-muted-foreground">· {a.tagline}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {id} → feature: {a.featureKey}
                    </div>
                  </div>
                  <span
                    className={
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium " +
                      (active === null
                        ? "bg-muted text-muted-foreground"
                        : active
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-destructive/15 text-destructive")
                    }
                  >
                    {active === null ? "…" : active ? "active" : "inactive"}
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-foreground/80">{a.featureLabel}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {a.featureSurfaces.map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && (
        <div className="rounded-2xl border border-destructive/30 bg-card/80 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {data && (
        <>
          <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
            <h2 className="text-sm font-semibold">Resolved agent</h2>
            <div className="mt-3 divide-y divide-border/40">
              <Row label="Agent key" value={data.agentKey} />
              <Row label="Provider" value={data.provider} />
              <Row label="External agent id" value={data.externalAgentId} />
              <Row label="Client tool name" value={data.clientToolName} />
            </div>
          </section>

          <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Dynamic variables we send</h2>
              <CopyBtn text={dynamicVarsJson} label="JSON" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              These are passed to ElevenLabs on session start. Reference them in the prompt as{" "}
              <code className="font-mono">{"{{user_id}}"}</code>,{" "}
              <code className="font-mono">{"{{organisation_id}}"}</code>,{" "}
              <code className="font-mono">{"{{first_name}}"}</code>.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {dynamicVarsJson}
            </pre>
          </section>

          <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">ElevenLabs client-tool schema</h2>
              <CopyBtn text={toolSchema} label="Schema" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Paste this into ElevenLabs → your agent → Client Tools.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {toolSchema}
            </pre>
          </section>

          <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Suggested system prompt</h2>
              <CopyBtn text={SYSTEM_PROMPT_TEMPLATE} label="Prompt" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Drop this into the agent's System Prompt field. Edit the persona to taste, the field
              list and allowed values match the live database.
            </p>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {SYSTEM_PROMPT_TEMPLATE}
            </pre>
          </section>

          <section className="rounded-3xl border border-border/60 bg-card/80 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Data-collection / extraction schema</h2>
              <CopyBtn text={EXTRACTION_SCHEMA_PROMPT} label="Schema prompt" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Paste this into ElevenLabs → your agent → <strong>Analysis</strong> →{" "}
              <strong>Data collection</strong> (or any post-call extraction prompt). It defines the
              exact JSON the model should produce.
            </p>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-muted/40 p-3 font-mono text-xs leading-relaxed">
              {EXTRACTION_SCHEMA_PROMPT}
            </pre>
          </section>
        </>
      )}
    </div>
  );
}
