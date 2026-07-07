/**
 * Client-side tool surface for Anna (feedback agent).
 *
 * Anna has one tool: `write_feedback`. It runs a best-effort sentiment
 * classification and writes to `public.user_feedback` via the authenticated
 * `submitFeedback` server function (TanStack — feedback is one of the few
 * flows that doesn't go through edge fns).
 */
import { useMemo } from "react";
import { toast } from "sonner";
import { submitFeedback, classifyFeedbackSentiment } from "@/server/features/feedback.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

type Sentiment = "positive" | "neutral" | "negative";
type FeedbackType = "bug" | "suggestion" | "praise" | "question" | "confusion" | "other";
type Severity = "low" | "medium" | "high" | "blocker";
type ToolFn = (params?: Record<string, unknown>) => Promise<string>;

async function detectSentiment(text: string): Promise<Sentiment> {
  try {
    const res = await callAuthedServerFn(classifyFeedbackSentiment, { data: { text } });
    return (res?.sentiment as Sentiment) ?? "neutral";
  } catch {
    return "neutral";
  }
}

function captureContext() {
  if (typeof window === "undefined") return {};
  return {
    route: window.location.pathname + window.location.search,
    viewport: { w: window.innerWidth, h: window.innerHeight },
    user_agent: navigator.userAgent,
    app_version:
      (import.meta.env.VITE_APP_VERSION as string | undefined) ?? "dev",
  };
}

export function useFeedbackAgentTools(): Record<string, ToolFn> {
  return useMemo(
    () => ({
      write_feedback: async (params: Record<string, unknown> = {}) => {
        const p = params as {
          category?: string;
          summary?: string;
          sentiment?: Sentiment;
          feedback_type?: FeedbackType;
          severity?: Severity;
          specific_feature?: string;
          expected_vs_actual?: string;
        };
        const summary = (p.summary ?? "").trim();
        if (!summary) {
          return JSON.stringify({ success: false, error: "summary is required" });
        }

        const detected = await detectSentiment(summary);
        const sentiment: Sentiment = detected || p.sentiment || "neutral";

        try {
          const res = await callAuthedServerFn(submitFeedback, {
            data: {
              category: p.category,
              body: summary,
              metadata: { source: "voice", sentiment },
              feedback_type: p.feedback_type,
              severity: p.severity,
              specific_feature: p.specific_feature,
              expected_vs_actual: p.expected_vs_actual,
              context: captureContext(),
            },
          });
          if (!res) {
            toast.error("Please sign in to send feedback.");
            return JSON.stringify({ success: false, error: "not_signed_in" });
          }
          toast.success("Feedback saved, thanks for sharing!", {
            description: `Sentiment: ${sentiment}`,
          });
          return JSON.stringify({ success: true, sentiment });
        } catch (e) {
          const message = e instanceof Error ? e.message : "save_failed";
          toast.error("Couldn't save your feedback, please try again.");
          return JSON.stringify({ success: false, error: message });
        }
      },
    }),
    [],
  );
}
