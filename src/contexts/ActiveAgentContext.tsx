import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { AGENT_REGISTRY, AGENT_IDS, type AgentId } from "@/modules/agents/registry";
import { AGENT_BINDINGS } from "@/modules/agents/bindings";
import { mintAgentToken } from "@/modules/agents/aria-token";
import { GradientOrb } from "@/components/GradientOrb";
import { glassSurface } from "@/design-system";
import { supabase } from "@/integrations/supabase/client";

export type SessionPhase = "idle" | "starting" | "connected" | "disconnected" | "error";

export type AgentMode = "voice" | "text";

export interface ActiveAgentContextValue {
  activeAgentId: AgentId | null;
  mode: AgentMode;
  phase: SessionPhase;
  transcript: string[];
  isSpeaking: boolean;
  isPaused: boolean;
  silenceWarning: boolean;
  startAgent: (agentId: AgentId, mode?: AgentMode) => Promise<void>;
  endAgent: () => Promise<void>;
  togglePause: () => void;
  sendUserMessage: (text: string) => void;
}

const ActiveAgentContext = createContext<ActiveAgentContextValue | null>(null);

export function useActiveAgent(): ActiveAgentContextValue {
  const ctx = useContext(ActiveAgentContext);
  if (!ctx) {
    throw new Error("useActiveAgent must be used inside <ActiveAgentProvider>");
  }
  return ctx;
}

const SILENCE_WARNING_MS = 30_000;

// Toggle to false (or remove block) once warm-path target is verified.
const TIMING = true;
type Marks = { tap: number; firstAgentAudio: boolean };

// ---- timing bus (dev-only HUD plumbing) ----
type TimingMark = { label: string; ms: number; tapId: number };
type TimingListener = (marks: TimingMark[], tapId: number) => void;
const timingListeners = new Set<TimingListener>();
let currentTapId = 0;
let currentMarks: TimingMark[] = [];
function emitTimingReset() {
  currentTapId += 1;
  currentMarks = [];
  for (const l of timingListeners) l(currentMarks, currentTapId);
}
function emitTimingMark(label: string, ms: number) {
  currentMarks = [...currentMarks, { label, ms, tapId: currentTapId }];
  for (const l of timingListeners) l(currentMarks, currentTapId);
}
function emitTimingHide() {
  currentMarks = [];
  currentTapId += 1;
  for (const l of timingListeners) l(currentMarks, currentTapId);
}

function logMark(marks: Marks | null, label: string) {
  if (!TIMING || !marks) return;
  const dt = Math.round(performance.now() - marks.tap);
  console.log(`[orb-timing] ${label} +${dt}ms`);
  emitTimingMark(label, dt);
}

function colourForMs(ms: number): string {
  if (ms <= 500) return "text-emerald-400";
  if (ms <= 1500) return "text-amber-400";
  return "text-rose-400";
}

const LABEL_ABBR: Record<string, string> = {
  mic_ready: "mic",
  token_ready: "tok",
  context_ready: "ctx",
  startSession_resolved: "start",
  onConnect: "conn",
  "first_agent_audio (proxy: first ai msg)": "audio",
};
function abbrLabel(label: string): string {
  return LABEL_ABBR[label] ?? label.slice(0, 4);
}
function fmtMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}`;
}

function OrbTimingHUD() {
  const [marks, setMarks] = useState<TimingMark[]>([]);
  const [tapId, setTapId] = useState(0);
  const [hidden, setHidden] = useState(true);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const listener: TimingListener = (m, id) => {
      setMarks(m);
      setTapId(id);
      if (m.length === 0) {
        setHidden(true);
        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        return;
      }
      setHidden(false);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => setHidden(true), 30_000);
    };
    timingListeners.add(listener);
    return () => {
      timingListeners.delete(listener);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (marks.length === 0) return null;
  const total = marks[marks.length - 1].ms;
  const isCold = total > 2500;

  return (
    <AnimatePresence>
      {!hidden && (
        <motion.div
          key={tapId}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-[10000] ${glassSurface} px-2.5 py-1.5 shadow-2xl shadow-black/40 text-[10px] leading-tight max-w-[calc(100vw-1rem)] overflow-x-auto`}
        >
          <div className="flex items-center gap-2 whitespace-nowrap">
            <div className="flex items-center gap-1 shrink-0">
              <GradientOrb className="h-2 w-2" variant="default" glow={false} />
              <span className="text-foreground/80 tracking-wide uppercase text-[9px]">orb</span>
            </div>
            <span
              className={`uppercase text-[9px] tracking-wider shrink-0 ${isCold ? "text-amber-400" : "text-emerald-400"}`}
            >
              {isCold ? "cold" : "warm"}
            </span>
            {marks.map((m, i) => (
              <span key={`${tapId}-${i}-${m.label}`} className="flex items-center gap-1 shrink-0">
                <span className="text-foreground/30">·</span>
                <span className="text-muted-foreground">{abbrLabel(m.label)}</span>
                <span className={`tabular-nums ${colourForMs(m.ms)}`}>{fmtMs(m.ms)}</span>
              </span>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ProviderInner({ children }: { children: ReactNode }) {
  const [activeAgentId, setActiveAgentId] = useState<AgentId | null>(null);
  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [transcript, setTranscript] = useState<string[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [mode, setMode] = useState<AgentMode>("voice");
  const lastActivityRef = useRef<number>(Date.now());
  const activeAgentIdRef = useRef<AgentId | null>(null);

  // Per-agent context cache + in-flight dedupe ref. Filled eagerly on mount
  // (and reused on each tap). Falls back to a fresh on-tap fetch if the
  // cache is empty (e.g. preload failed) — never blocks the orb.
  const contextCacheRef = useRef<Partial<Record<AgentId, Record<string, string>>>>({});
  const contextInflightRef = useRef<
    Partial<Record<AgentId, Promise<Record<string, string> | null>>>
  >({});
  const marksRef = useRef<Marks | null>(null);
  const intentionalEndRef = useRef<boolean>(false);
  const isStartingRef = useRef<boolean>(false);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);

  function getContext(agentId: AgentId): Promise<Record<string, string> | null> {
    const cached = contextCacheRef.current[agentId];
    if (cached) return Promise.resolve(cached);
    const inflight = contextInflightRef.current[agentId];
    if (inflight) return inflight;
    const binding = AGENT_BINDINGS[agentId];
    if (!binding?.loadContext) return Promise.resolve(null);
    const p = binding
      .loadContext()
      .then((ctx) => {
        if (ctx) contextCacheRef.current[agentId] = ctx;
        return ctx;
      })
      .finally(() => {
        delete contextInflightRef.current[agentId];
      });
    contextInflightRef.current[agentId] = p;
    return p;
  }

  // Eagerly preload all agents' contexts on mount. Failures are swallowed —
  // startAgent will fall back to an on-tap fetch via getContext().
  useEffect(() => {
    let cancelled = false;
    const path = typeof window !== "undefined" ? window.location.pathname : "";
    const PUBLIC_PATHS = new Set(["/", "/auth", "/onboarding", "/reset-password"]);
    if (!PUBLIC_PATHS.has(path)) {
      void (async () => {
        const { data } = await supabase.auth.getSession();
        if (cancelled || !data.session) return;
        for (const id of AGENT_IDS) {
          getContext(id).catch((err) => {
            console.warn(`[ActiveAgent] preload context failed for ${id}`, err);
          });
        }
      })();
    }
    // Diagnostic only — does NOT prompt the user.
    if (TIMING && typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((p) => console.log(`[orb-timing] mic_permission_state=${p.state}`))
        .catch(() => {
          /* not supported — fine */
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Register the union of all bound agents' clientTools on the global
  // useConversation. ElevenLabs will only invoke the tools each agent is
  // actually configured for server-side, so unused tools are harmless.
  type ClientTool = (
    parameters: Record<string, unknown>,
  ) => void | string | number | Promise<void | string | number>;
  const allTools = AGENT_IDS.reduce<Record<string, ClientTool>>((acc, id) => {
    const hook = AGENT_BINDINGS[id]?.useTools;
    if (hook) Object.assign(acc, hook() as Record<string, ClientTool>);
    return acc;
  }, {});
  const clientTools = useMemo(() => allTools, [JSON.stringify(Object.keys(allTools))]);

  const conversation = useConversation({
    clientTools,
    onConnect: () => {
      logMark(marksRef.current, "onConnect");
      setPhase("connected");
      lastActivityRef.current = Date.now();
    },
    onDisconnect: () => {
      console.log(
        "[ActiveAgent] disconnect @",
        typeof window !== "undefined" ? window.location.pathname : "?",
      );
      setIsPaused(false);
      setSilenceWarning(false);
      // Always tear down on disconnect (agent ended call, user ended,
      // or transient drop). User restarts the conversation to reconnect.
      marksRef.current = null;
      emitTimingHide();
      setActiveAgentId(null);
      activeAgentIdRef.current = null;
      intentionalEndRef.current = false;
      setPhase("idle");
    },
    onError: (err: unknown) => {
      console.error(
        "[ActiveAgent] error @",
        typeof window !== "undefined" ? window.location.pathname : "?",
        err,
      );
      // Treat errors the same as a disconnect — tear the session down so the
      // pill disappears instead of inviting the user to reconnect.
      setActiveAgentId(null);
      activeAgentIdRef.current = null;
      setPhase("idle");
      emitTimingHide();
    },
    onMessage: (message: { source?: string; message?: unknown }) => {
      lastActivityRef.current = Date.now();
      setSilenceWarning(false);
      try {
        if (
          TIMING &&
          marksRef.current &&
          !marksRef.current.firstAgentAudio &&
          message?.source === "ai"
        ) {
          marksRef.current.firstAgentAudio = true;
          logMark(marksRef.current, "first_agent_audio (proxy: first ai msg)");
        }
        const id = activeAgentIdRef.current;
        const label = id ? (AGENT_REGISTRY[id]?.displayName ?? "Agent") : "Agent";
        if (message?.source === "user" && typeof message.message === "string") {
          const line = `You: ${message.message}`;
          setTranscript((t) => (t[t.length - 1] === line ? t : [...t, line]));
        } else if (message?.source === "ai" && typeof message.message === "string") {
          setTranscript((t) => [...t, `${label}: ${message.message}`]);
        }
      } catch {
        /* noop */
      }
    },
  });

  // Silence-warning timer
  useEffect(() => {
    if (phase !== "connected" || isPaused) return;
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > SILENCE_WARNING_MS) {
        setSilenceWarning(true);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [phase, isPaused]);

  const startAgent = useCallback(
    async (agentId: AgentId, nextMode: AgentMode = "voice") => {
      if (!AGENT_REGISTRY[agentId]) return;
      // Single-start guard — prevents racing starts from rapid taps or
      // reconnect attempts compounding on top of an in-flight session.
      if (isStartingRef.current) return;
      const binding = AGENT_BINDINGS[agentId];
      if (!binding) {
        console.error(`[ActiveAgent] No binding for agent ${agentId}`);
        return;
      }
      isStartingRef.current = true;
      const sameSession =
        activeAgentIdRef.current === agentId && mode === nextMode;
      const marks: Marks = { tap: performance.now(), firstAgentAudio: false };
      marksRef.current = marks;
      emitTimingReset();
      intentionalEndRef.current = false;
      let micStream: MediaStream | null = null;
      try {
        // If switching to a different agent/mode while one is live, end the
        // previous session cleanly before starting the new one.
        if (activeAgentIdRef.current && !sameSession) {
          try {
            await conversation.endSession();
          } catch {
            /* already ended */
          }
        }
        setPhase("starting");
        // Preserve transcript when reconnecting the same agent/mode after a
        // transient disconnect; only clear on agent/mode switch.
        if (!sameSession) setTranscript([]);
        setMode(nextMode);
        setActiveAgentId(agentId);
        activeAgentIdRef.current = agentId;

        // Run mic permission, token mint, and context load in parallel.
        // Each rejection still surfaces via Promise.all → outer catch, so
        // existing error handling for mic-denial / token-failure is preserved.
        const micP =
          nextMode === "voice"
            ? navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
                logMark(marks, "mic_ready");
                micStream = s;
                micTrackRef.current = s.getAudioTracks()[0] ?? null;
                return s;
              })
            : Promise.resolve(null);

        const tokenP = mintAgentToken(agentId, nextMode).then((t) => {
          logMark(marks, "token_ready");
          return t;
        });

        const ctxP = getContext(agentId)
          .then((c) => {
            logMark(marks, "context_ready");
            return c ?? undefined;
          })
          .catch((err) => {
            // Context failure must never block the session — match prior behaviour.
            console.error("[ActiveAgent] loadContext failed", err);
            return undefined;
          });

        const [, token, ctxVars] = await Promise.all([micP, tokenP, ctxP]);
        // Inject the active agent key as a Dynamic Variable so a single
        // shared ElevenLabs tool (e.g. `write_progress_logs`) can route to
        // the right `agent_key` server-side instead of being duplicated per
        // agent with a hardcoded Constant Value.
        const dynamicVariables = { ...(ctxVars ?? {}), agent_key: agentId };

        if (nextMode === "text") {
          if (!token?.signedUrl) throw new Error("No signed URL returned");
          await conversation.startSession({
            signedUrl: token.signedUrl,
            connectionType: "websocket",
            textOnly: true,
            dynamicVariables,
          });
        } else {
          if (!token?.conversationToken) {
            throw new Error("No conversation token returned");
          }
          await conversation.startSession({
            conversationToken: token.conversationToken,
            connectionType: "webrtc",
            dynamicVariables,
          });
        }
        logMark(marks, "startSession_resolved");
      } catch (err) {
        console.error("[ActiveAgent] startAgent failed", err);
        // Stop any mic tracks we opened so the OS mic indicator clears
        // immediately when the connection fails (token error, CORS, etc.).
        try {
          const s = micStream as MediaStream | null;
          s?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
        } catch {
          /* noop */
        }
        micTrackRef.current = null;
        setPhase("error");
        // Keep activeAgentId set on error so the pill stays visible with a
        // "Tap to reconnect" affordance. The user can retry or End.
        marksRef.current = null;
      } finally {
        isStartingRef.current = false;
      }
    },
    [conversation, mode],
  );

  const endAgent = useCallback(async () => {
    intentionalEndRef.current = true;
    try {
      await conversation.endSession();
    } catch {
      /* noop */
    }
    if (micTrackRef.current) {
      try {
        micTrackRef.current.stop();
      } catch {
        /* noop */
      }
      micTrackRef.current = null;
    }
    setActiveAgentId(null);
    activeAgentIdRef.current = null;
    setPhase("idle");
    setIsPaused(false);
    setSilenceWarning(false);
    emitTimingHide();
  }, [conversation]);

  const togglePause = useCallback(() => {
    setIsPaused((p) => {
      const next = !p;
      try {
        conversation.setVolume({ volume: next ? 0 : 1 });
      } catch {
        /* noop */
      }
      if (micTrackRef.current) {
        micTrackRef.current.enabled = !next;
      }
      return next;
    });
  }, [conversation]);

  const sendUserMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      try {
        // Optimistically append the user's message — the SDK doesn't reliably
        // echo `source: "user"` for text-only sessions.
        setTranscript((t) => [...t, `You: ${trimmed}`]);
        conversation.sendUserMessage(trimmed);
      } catch (err) {
        console.error("[ActiveAgent] sendUserMessage failed", err);
      }
    },
    [conversation],
  );

  const value: ActiveAgentContextValue = {
    activeAgentId,
    mode,
    phase,
    transcript,
    isSpeaking: !!conversation.isSpeaking,
    isPaused,
    silenceWarning,
    startAgent,
    endAgent,
    togglePause,
    sendUserMessage,
  };

  return (
    <ActiveAgentContext.Provider value={value}>
      {children}
      {TIMING && <OrbTimingHUD />}
    </ActiveAgentContext.Provider>
  );
}

export function ActiveAgentProvider({ children }: { children: ReactNode }) {
  return (
    <ConversationProvider>
      <ProviderInner>{children}</ProviderInner>
    </ConversationProvider>
  );
}
