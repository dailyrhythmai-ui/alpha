import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { GradientOrb } from "@/components/GradientOrb";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/agents/StatusDot";
import { TranscriptButton } from "@/components/agents/TranscriptButton";
import { TranscriptSheet } from "@/components/agents/TranscriptSheet";
import {
  getOnboardingVoiceToken,
  logOnboardingVoiceEvent,
} from "@/server/agents/onboarding-voice.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import type { OnboardingQuestion } from "../types";

interface VoiceOnboardingProps {
  agentName?: string;
  onRestart: () => void;
  onAnswer: (field: string, value: unknown) => void;
  onComplete: () => void;
  questions?: OnboardingQuestion[];
  expectedKeys?: string[];
  requiredKeys?: string[];
}

type Phase = "idle" | "connecting" | "live" | "error";

export function VoiceOnboarding(props: VoiceOnboardingProps) {
  return (
    <ConversationProvider>
      <VoiceOnboardingInner {...props} />
    </ConversationProvider>
  );
}

const WRAPPER_KEYS = ["onboarding_data", "data", "payload", "input", "json", "arguments"];

function unwrapPayload(raw: Record<string, unknown>): Record<string, unknown> {
  let working: Record<string, unknown> = raw;
  for (const wk of WRAPPER_KEYS) {
    const wrapped = working[wk];
    if (wrapped == null) continue;
    if (typeof wrapped === "string") {
      try {
        const parsed = JSON.parse(wrapped);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          working = parsed as Record<string, unknown>;
          break;
        }
      } catch {
        /* not json, ignore */
      }
    } else if (typeof wrapped === "object" && !Array.isArray(wrapped)) {
      working = wrapped as Record<string, unknown>;
      break;
    }
  }
  // One more level: { onboarding_data: { answers: {...} } } already unwrapped to { answers: {...} } below.
  return working;
}

function flattenAnswers(working: Record<string, unknown>): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  const responses = (working as { responses?: unknown }).responses;
  const answers = (working as { answers?: unknown }).answers;
  if (Array.isArray(responses)) {
    for (const r of responses) {
      const row = r as { question_key?: unknown; key?: unknown; value?: unknown };
      const k = row?.question_key ?? row?.key;
      if (typeof k === "string" && k) flat[k] = row?.value;
    }
  } else if (answers && typeof answers === "object" && !Array.isArray(answers)) {
    for (const [k, v] of Object.entries(answers as Record<string, unknown>)) flat[k] = v;
  } else {
    for (const [k, v] of Object.entries(working)) {
      if (k === "responses" || k === "answers") continue;
      flat[k] = v;
    }
  }
  return flat;
}

function VoiceOnboardingInner({ onRestart, onAnswer, onComplete }: VoiceOnboardingProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState<string>("");
  const [transcript, setTranscript] = useState<string[]>([]);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const completedRef = useRef(false);
  const onAnswerRef = useRef(onAnswer);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onAnswerRef.current = onAnswer;
    onCompleteRef.current = onComplete;
  }, [onAnswer, onComplete]);

  const conversation = useConversation({
    clientTools: {
      write_onboarding: (params: Record<string, unknown> = {}): string => {
        try {
          const working = unwrapPayload(params || {});
          // Handle one extra wrap level e.g. { onboarding_data: "{\"answers\":{...}}" }
          const inner = working.answers || working.responses ? working : unwrapPayload(working);
          const flat = flattenAnswers(inner);
          let applied = 0;
          for (const [k, v] of Object.entries(flat)) {
            if (!k) continue;
            try {
              onAnswerRef.current?.(k, v);
              applied += 1;
            } catch {
              /* noop */
            }
          }
          completedRef.current = true;
          // Fire-and-forget logging — must NOT block the tool result.
          callAuthedServerFn(logOnboardingVoiceEvent, {
            data: {
              event: "onboarding_voice_completed",
              payload: { answered: applied, via: "submit_tool" },
            },
          }).catch(() => {});
          // Trigger the summary transition immediately. Session cleanup happens separately.
          try {
            onCompleteRef.current?.();
          } catch {
            /* noop */
          }
          // Return immediately so ElevenLabs doesn't time out.
          return JSON.stringify({ ok: true, submitted: applied });
        } catch (e) {
          return JSON.stringify({
            ok: false,
            error: e instanceof Error ? e.message : "submit failed",
          });
        }
      },
    },
    onMessage: (message: { source?: string; message?: string }) => {
      if (message?.message) {
        const line = `${message.source === "user" ? "You" : "Aria"}: ${message.message}`;
        setLastTranscript(line);
        setTranscript((prev) => [...prev.slice(-19), line]);
      }
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : "Voice connection error";
      setErrorMsg(msg);
      setPhase("error");
      callAuthedServerFn(logOnboardingVoiceEvent, {
        data: { event: "onboarding_voice_error", payload: { message: msg } },
      }).catch(() => {});
    },
    onDisconnect: () => {
      if (!completedRef.current && phase === "live") {
        setPhase("error");
        setErrorMsg("Voice session ended unexpectedly.");
        callAuthedServerFn(logOnboardingVoiceEvent, {
          data: { event: "onboarding_voice_aborted" },
        }).catch(() => {});
      }
    },
  });

  // Close the WebRTC session AFTER the tool result has been returned and we've moved on.
  useEffect(() => {
    if (!completedRef.current) return;
    const t = setTimeout(() => {
      try {
        const r = conversation.endSession() as unknown as Promise<unknown> | void;
        if (r && typeof (r as Promise<unknown>).then === "function")
          (r as Promise<unknown>).catch(() => {});
      } catch {
        /* noop */
      }
    }, 500);
    return () => clearTimeout(t);
  }, [phase, conversation]);

  const start = useCallback(async () => {
    setErrorMsg(null);
    setPhase("connecting");
    completedRef.current = false;
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const tokenResult = await callAuthedServerFn(getOnboardingVoiceToken);
      if (!tokenResult) throw new Error("Please sign in to start voice onboarding.");
      const { conversationToken, dynamicVariables } = tokenResult;
      await conversation.startSession({
        conversationToken,
        connectionType: "webrtc",
        ...(dynamicVariables ? { dynamicVariables } : {}),
      });
      setPhase("live");
      callAuthedServerFn(logOnboardingVoiceEvent, {
        data: { event: "onboarding_voice_started" },
      }).catch(() => {});
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Couldn't start voice onboarding.";
      setErrorMsg(msg);
      setPhase("error");
      callAuthedServerFn(logOnboardingVoiceEvent, {
        data: { event: "onboarding_voice_error", payload: { message: msg, stage: "start" } },
      }).catch(() => {});
    }
  }, [conversation]);

  const cancel = useCallback(async () => {
    completedRef.current = true; // suppress the unexpected-disconnect handler
    try {
      await conversation.endSession();
    } catch {
      /* noop */
    }
    callAuthedServerFn(logOnboardingVoiceEvent, {
      data: { event: "onboarding_voice_aborted", payload: { stopped_by_user: true } },
    }).catch(() => {});
    onRestart();
  }, [conversation, onRestart]);

  const isSpeaking = conversation.isSpeaking;
  const status = conversation.status;

  const isLive = phase === "live";
  const isConnecting = phase === "connecting";
  const isIdle = phase === "idle";

  const statusLabel = isConnecting
    ? "Connecting…"
    : isLive
      ? isSpeaking
        ? "Speaking…"
        : "Listening…"
      : phase === "error"
        ? "Voice unavailable"
        : "Tap to talk";

  const handleOrbClick = () => {
    if (isIdle || phase === "error") void start();
  };

  return (
    <div className="relative flex min-h-[calc(100dvh-6rem)] flex-col items-center justify-start overflow-hidden px-6 pt-[calc(50dvh-18rem)]">
      <div className="h-5 flex items-center justify-center">
        <StatusDot isSpeaking={isSpeaking} visible={isLive} />
      </div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="mb-2 text-sm font-medium text-muted-foreground"
      >
        aria
      </motion.p>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="mb-6 text-xs text-muted-foreground/60"
      >
        {statusLabel}
      </motion.p>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1 }}
      >
        <button
          onClick={handleOrbClick}
          disabled={isConnecting || isLive}
          className="focus:outline-none disabled:cursor-default"
          aria-label={statusLabel}
        >
          <GradientOrb
            className="h-72 w-72 sm:h-80 sm:w-80 md:h-96 md:w-96 cursor-pointer"
            variant="default"
            glow
          />
        </button>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.3 }}
        className="relative z-10 mt-4 flex flex-col items-center text-center w-full max-w-sm"
      >
        <p className="text-xs text-muted-foreground/60">powered by hexai</p>
        <p className="mt-1.5 text-[11px] text-muted-foreground/40">
          "Aria will guide your setup by voice, she'll move you to the review screen
          automatically."
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {isLive && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-6 rounded-full border border-border/30 text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all font-medium"
              onClick={() => void cancel()}
            >
              Cancel & start over
            </Button>
          )}
          {isLive && (
            <TranscriptButton
              onClick={() => {
                setSeenCount(transcript.length);
                setTranscriptOpen(true);
              }}
              unreadCount={Math.max(0, transcript.length - seenCount)}
            />
          )}
        </div>

        {!isLive && lastTranscript && (
          <p className="mt-4 max-w-sm text-xs text-muted-foreground/70 line-clamp-3">
            {lastTranscript}
          </p>
        )}

        {phase === "error" && (
          <div className="mt-4 flex w-full items-center gap-2 rounded-2xl border border-destructive/30 bg-card/80 backdrop-blur-xl p-3 text-left">
            <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            <p className="text-xs text-muted-foreground">
              {errorMsg ?? "Something went wrong with the voice session."}
            </p>
          </div>
        )}

        {(isIdle || phase === "error") && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 rounded-full border border-border/30 text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all font-medium"
            onClick={onRestart}
          >
            Choose again
          </Button>
        )}
      </motion.div>

      <TranscriptSheet
        open={transcriptOpen}
        onOpenChange={(open) => {
          setTranscriptOpen(open);
          if (open) setSeenCount(transcript.length);
        }}
        lines={transcript}
        agentDisplayName="aria"
      />
    </div>
  );
}
