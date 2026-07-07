import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, MicOff, X } from "lucide-react";
import { useActiveAgent } from "@/contexts/ActiveAgentContext";
import { AGENT_REGISTRY } from "@/modules/agents/registry";
import { GradientOrb } from "@/components/GradientOrb";
import { cn } from "@/lib/utils";

const HIDDEN_ROUTES = ["/", "/auth", "/onboarding", "/reset-password"];

interface PillPos {
  x: number;
  y: number;
}

export function FloatingAgentPill() {
  const { activeAgentId, mode, phase, isSpeaking, isPaused, endAgent, togglePause } =
    useActiveAgent();
  const navigate = useNavigate();
  const location = useLocation();

  const [dragPos, setDragPos] = useState<PillPos | null>(null);
  const draggingRef = useRef(false);
  const startRef = useRef<{
    x: number;
    y: number;
    px: number;
    py: number;
  } | null>(null);
  const movedRef = useRef(false);

  const agentConfig = activeAgentId ? AGENT_REGISTRY[activeAgentId] : null;
  const agentTarget = agentConfig?.route ?? null;

  const shouldShow = useMemo(() => {
    if (!activeAgentId || !agentTarget) return false;
    // Only show the pill while the session is actively starting or live.
    // Once it disconnects (intentionally or not) we tear everything down —
    // the user must restart a conversation to bring the pill back.
    if (phase !== "starting" && phase !== "connected") return false;
    const path = location.pathname;
    if (HIDDEN_ROUTES.includes(path)) return false;
    // Hide on the agent's own page AND any sub-route under it (e.g.
    // `/agents/aria/history`). Strict equality used to fail for text-mode
    // chat surfaces if the path drifted at all, leaving the pill floating
    // over the conversation itself.
    if (path === agentTarget || path.startsWith(`${agentTarget}/`)) return false;
    return true;
  }, [activeAgentId, agentTarget, phase, location.pathname]);

  const statusLabel = useMemo(() => {
    if (phase === "starting") return "Connecting…";
    if (mode === "text") return "Chatting";
    if (isPaused) return "Paused";
    if (isSpeaking) return "Speaking…";
    return "Listening…";
  }, [phase, mode, isSpeaking, isPaused]);

  const handleNavigate = useCallback(() => {
    if (!agentTarget) return;
    navigate({ to: agentTarget });
  }, [agentTarget, navigate]);

  const handleEnd = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      void endAgent();
    },
    [endAgent],
  );

  const handleMute = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      togglePause();
    },
    [togglePause],
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("[data-pill-end]")) return;
      const rect = e.currentTarget.getBoundingClientRect();
      draggingRef.current = true;
      movedRef.current = false;
      startRef.current = {
        x: e.clientX,
        y: e.clientY,
        px: dragPos?.x ?? rect.left,
        py: dragPos?.y ?? rect.top,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [dragPos],
  );

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !startRef.current) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    if (!movedRef.current && Math.hypot(dx, dy) > 4) movedRef.current = true;
    if (movedRef.current) {
      const w = e.currentTarget.offsetWidth;
      const h = e.currentTarget.offsetHeight;
      const nx = Math.max(8, Math.min(window.innerWidth - w - 8, startRef.current.px + dx));
      const ny = Math.max(8, Math.min(window.innerHeight - h - 8, startRef.current.py + dy));
      setDragPos({ x: nx, y: ny });
    }
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const wasOnButton = (e.target as HTMLElement).closest("[data-pill-end]");
      draggingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      if (!movedRef.current && !wasOnButton) handleNavigate();
      startRef.current = null;
    },
    [handleNavigate],
  );

  useEffect(() => {
    if (!dragPos) return;
    const onResize = () => setDragPos(null);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [dragPos]);

  return (
    <AnimatePresence>
      {shouldShow && agentConfig && (
        <motion.div
          key="floating-agent-pill"
          initial={{ opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.9 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          style={
            dragPos
              ? {
                  left: dragPos.x,
                  top: dragPos.y,
                  right: "auto",
                  bottom: "auto",
                }
              : undefined
          }
          className={cn(
            "fixed right-4 z-[10000] select-none touch-none cursor-grab active:cursor-grabbing",
            "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]",
            "flex items-center gap-2.5 rounded-full",
            "border border-border/40 bg-card/85 backdrop-blur-xl",
            "shadow-lg shadow-black/10",
            "pl-1.5 pr-1.5 py-1.5",
          )}
          role="button"
          aria-label={`Return to ${agentConfig.displayName}`}
        >
          <div className="relative h-9 w-9 shrink-0">
            <GradientOrb
              className="h-9 w-9"
              variant={agentConfig.orbVariant}
              paused={isPaused}
              glow={false}
            />
            {phase === "connected" && !isPaused && mode !== "text" && (
              <span
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-card",
                  isSpeaking ? "bg-[hsl(210,80%,55%)]" : "bg-[hsl(25,95%,55%)]",
                )}
              />
            )}
          </div>

          <div className="flex flex-col leading-tight pr-1">
            <span className="text-[11px] font-medium text-foreground">
              {agentConfig.displayName}
            </span>
            <span className="text-[10px] text-muted-foreground">{statusLabel}</span>
          </div>

          {mode !== "text" && (
            <button
              data-pill-end
              onClick={handleMute}
              onPointerDown={(e) => e.stopPropagation()}
              disabled={phase === "starting"}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
                "disabled:opacity-40 disabled:cursor-not-allowed",
                isPaused
                  ? "text-[hsl(25,95%,55%)] hover:bg-muted/50"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
              )}
              aria-label={isPaused ? "Unmute conversation" : "Mute conversation"}
            >
              {isPaused ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            data-pill-end
            onClick={handleEnd}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              "ml-0.5 flex h-7 w-7 items-center justify-center rounded-full",
              "text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors",
            )}
            aria-label="End conversation"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
