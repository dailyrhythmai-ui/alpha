import { useCallback, useMemo, useEffect, useRef, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Send } from "lucide-react";
import { GradientOrb, type OrbVariant } from "@/components/GradientOrb";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StatusDot } from "@/components/agents/StatusDot";
import { TranscriptButton } from "@/components/agents/TranscriptButton";
import { TranscriptSheet } from "@/components/agents/TranscriptSheet";
import { useActiveAgent, type AgentMode } from "@/contexts/ActiveAgentContext";
import { AGENT_REGISTRY, type AgentId } from "@/modules/agents/registry";

interface TalkShellProps {
  agentKey: AgentId;
  mode?: AgentMode;
  footerSlot?: ReactNode;
}

export function TalkShell({ agentKey, mode = "voice", footerSlot }: TalkShellProps) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const agentConfig = AGENT_REGISTRY[agentKey];
  const {
    activeAgentId,
    mode: activeMode,
    phase,
    transcript,
    silenceWarning,
    startAgent,
    endAgent,
    togglePause,
    isPaused,
    isSpeaking,
    sendUserMessage,
  } = useActiveAgent();

  const isActive = activeAgentId === agentKey && activeMode === mode;
  const isConnected = isActive && phase === "connected";
  const isConnecting = isActive && phase === "starting";

  const handleOrbClick = useCallback(() => {
    if (mode === "text") return; // orb is decorative in text mode
    if (isConnected) {
      togglePause();
    } else if (!isConnecting) {
      void startAgent(agentKey, "voice");
    }
  }, [mode, isConnected, isConnecting, togglePause, startAgent, agentKey]);

  const statusLabel = useMemo(() => {
    if (mode === "text") {
      if (isConnecting) return "Connecting…";
      if (isConnected) return "Chatting";
      return "Tap send to start";
    }
    if (isConnecting) return "Connecting…";
    if (isPaused && isActive) return "Paused, tap to resume";
    if (isConnected) return isSpeaking ? "Speaking…" : "Listening…";
    return "Tap to talk";
  }, [mode, isConnecting, isPaused, isActive, isConnected, isSpeaking]);

  if (mode === "text") {
    return (
      <TextChatShell
        agentKey={agentKey}
        agentDisplayName={agentConfig.displayName}
        agentDescription={agentConfig.description}
        orbVariant={agentConfig.orbVariant}
        statusLabel={statusLabel}
        isActive={isActive}
        isConnected={isConnected}
        isConnecting={isConnecting}
        transcript={transcript}
        startAgent={() => void startAgent(agentKey, "text")}
        endAgent={() => void endAgent()}
        sendUserMessage={sendUserMessage}
        footerSlot={footerSlot}
      />
    );
  }

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-6 py-4">
      <div className="h-5 flex items-center justify-center">
        <StatusDot isSpeaking={isSpeaking} visible={isConnected && !isPaused} />
      </div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="mb-2 text-sm font-medium text-muted-foreground"
      >
        {agentConfig.displayName}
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
          disabled={isConnecting}
          className="focus:outline-none disabled:opacity-50"
          aria-label={statusLabel}
        >
          <GradientOrb
            className="h-56 w-56 sm:h-72 sm:w-72 md:h-80 md:w-80 cursor-pointer"
            variant={agentConfig.orbVariant}
            paused={isPaused && isActive}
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
        <p className="mt-1.5 text-[11px] text-muted-foreground/40">"{agentConfig.description}"</p>

        {isConnected && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 rounded-full border border-border/30 text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all font-medium"
            onClick={() => void endAgent()}
          >
            End the conversation
          </Button>
        )}

        {/* transcript moved to TranscriptSheet (toggle below) */}

        <AnimatePresence>
          {silenceWarning && isConnected && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-4 flex items-center gap-2 rounded-2xl border border-border bg-card/80 backdrop-blur-xl p-3 text-left"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                It's quiet, tap the orb again to end the session.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {footerSlot}
          {isActive && (
            <TranscriptButton
              onClick={() => {
                setSeenCount(transcript.length);
                setTranscriptOpen(true);
              }}
              unreadCount={Math.max(0, transcript.length - seenCount)}
            />
          )}
        </div>
      </motion.div>

      <TranscriptSheet
        open={transcriptOpen}
        onOpenChange={(open) => {
          setTranscriptOpen(open);
          if (open) setSeenCount(transcript.length);
        }}
        lines={transcript}
        agentDisplayName={agentConfig.displayName}
      />
    </div>
  );
}

interface TextChatShellProps {
  agentKey: AgentId;
  agentDisplayName: string;
  agentDescription: string;
  orbVariant: Exclude<OrbVariant, "paused">;
  statusLabel: string;
  isActive: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  transcript: string[];
  startAgent: () => void;
  endAgent: () => void;
  sendUserMessage: (text: string) => void;
  footerSlot?: ReactNode;
}

function TextChatShell({
  agentDisplayName,
  agentDescription,
  orbVariant,
  statusLabel,
  isActive,
  isConnected,
  isConnecting,
  transcript,
  startAgent,
  endAgent,
  sendUserMessage,
  footerSlot,
}: TextChatShellProps) {
  const [input, setInput] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight });
  }, [transcript.length]);

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    if (!isActive) {
      // Auto-start the text session, then queue the message after connect.
      startAgent();
      // Wait a tick — the SDK queues messages internally once connected.
      // For reliability, store the text and send via effect when connected.
      pendingRef.current = text;
      setInput("");
      return;
    }
    if (!isConnected) return;
    sendUserMessage(text);
    setInput("");
  }, [input, isActive, isConnected, sendUserMessage, startAgent]);

  const pendingRef = useRef<string | null>(null);
  useEffect(() => {
    if (isConnected && pendingRef.current) {
      const text = pendingRef.current;
      pendingRef.current = null;
      sendUserMessage(text);
    }
  }, [isConnected, sendUserMessage]);

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col items-center overflow-hidden px-4 pt-4 pb-3">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center"
      >
        <GradientOrb className="h-20 w-20" variant={orbVariant} glow={isConnected} />
        <p className="mt-2 text-sm font-medium text-muted-foreground">{agentDisplayName}</p>
        <p className="text-[11px] text-muted-foreground/60">{statusLabel}</p>
      </motion.div>

      <div
        ref={scrollerRef}
        className="mt-4 w-full max-w-md flex-1 overflow-y-auto rounded-2xl border border-border/40 bg-card/60 backdrop-blur-md p-3 min-h-[240px]"
      >
        {transcript.length === 0 ? (
          <p className="text-xs text-muted-foreground/60 text-center py-8">"{agentDescription}"</p>
        ) : (
          transcript.map((line, i) => {
            const isUser = line.startsWith("You:");
            return (
              <div key={i} className={`mb-2 flex ${isUser ? "justify-end" : "justify-start"}`}>
                <p
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-xs ${
                    isUser ? "bg-primary/15 text-foreground" : "bg-muted/60 text-foreground"
                  }`}
                >
                  {line.replace(/^(You|[^:]+):\s*/, "")}
                </p>
              </div>
            );
          })
        )}
      </div>

      {(isActive || isConnecting) && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 rounded-full border border-border/30 text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all font-medium"
          onClick={endAgent}
        >
          End the conversation
        </Button>
      )}

      {footerSlot && <div className="mt-3">{footerSlot}</div>}

      <div className="mt-2 mx-auto flex w-full max-w-md gap-2">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Type a message…"
          rows={1}
          className="min-h-[44px] max-h-[120px] rounded-2xl border-border/40 bg-card/60 backdrop-blur-md text-sm resize-none"
        />
        <Button
          onClick={handleSend}
          disabled={!input.trim() || isConnecting}
          className="h-11 w-11 shrink-0 rounded-2xl p-0"
          aria-label="Send"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
