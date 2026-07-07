/**
 * SUPPORT_CONTEXTS — single source of truth for the two support topic chips.
 *
 * The "support context" is the topic the user picked for their support
 * routine — it describes the conversation setup, not an analytics result or
 * a captured response.
 *
 * Used by:
 *   - SupportHomeCard (chip selector + default custom-text seed)
 *   - /support reminders page (chip selector)
 *   - upsertAgentRoutineFn / actions.agent.ts (server validators)
 *   - Onboarding `onb_support_agent_context` question (option values
 *     match exactly: general | custom | reflection)
 *   - ElevenLabs dynamic variable `{{context}}` so the support_agent
 *     (and any future first-class agent that owns support routines, e.g.
 *     meditation_agent, coach_agent) can branch its prompt + tools per topic.
 *
 * Add a new topic here and it propagates everywhere automatically.
 */
export const SUPPORT_CONTEXTS = ["general", "custom", "reflection"] as const;
export type SupportContext = (typeof SUPPORT_CONTEXTS)[number];

export interface SupportContextMeta {
  label: string;
  description: string;
  /** Used as the default custom text when the user picks this topic. Custom = blank
   *  so the user must write their own. */
  defaultPrompt: string;
}

// NOTE: `defaultPrompt` (general) intentionally mirrors the SMS / WhatsApp
// fallback copy declared in
// `supabase/functions/_shared/actions.agent.ts → SUPPORT_CONTEXT_FALLBACK_TEXT`.
// Edge functions cannot import from `src/`, so the strings live in two places
// by convention — update BOTH if you change the wording.
export const SUPPORT_CONTEXT_META: Record<SupportContext, SupportContextMeta> = {
  general: {
    label: "General",
    description: "Catch up on today's missing logs and a quick check-in.",
    defaultPrompt: "How are you doing today? One word or one line is enough.",
  },
  custom: {
    label: "Custom",
    description: "Your own topic, write what you want asked.",
    defaultPrompt: "",
  },
  reflection: {
    label: "Reflection",
    description: "End-of-day reflection, what went well, what didn't, what's next.",
    defaultPrompt:
      "Take a moment, what stood out today, and what's on your mind for tomorrow?",
  },
};

export function isSupportContext(value: unknown): value is SupportContext {
  return typeof value === "string" && (SUPPORT_CONTEXTS as readonly string[]).includes(value);
}

export function defaultPromptFor(context: SupportContext, fallback = ""): string {
  return SUPPORT_CONTEXT_META[context].defaultPrompt || fallback;
}
