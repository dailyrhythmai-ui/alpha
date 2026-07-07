import { motion } from "framer-motion";
import { MessageSquare } from "lucide-react";
import { GradientOrb } from "@/components/GradientOrb";
import { AGENT_REGISTRY, type AgentId } from "@/modules/agents/registry";

interface AgentModeToggleProps {
  agentKey: AgentId;
  mode: "voice" | "text";
  onToggle: () => void;
}

export function AgentModeToggle({ agentKey, mode, onToggle }: AgentModeToggleProps) {
  const variant = AGENT_REGISTRY[agentKey].orbVariant;
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
      onClick={onToggle}
      className="mt-6 flex items-center gap-2 rounded-full border border-border/30 bg-card/60 backdrop-blur-md px-4 py-2 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all"
    >
      {mode === "voice" ? (
        <>
          <MessageSquare className="h-3.5 w-3.5" />
          Type instead
        </>
      ) : (
        <>
          <GradientOrb className="h-4 w-4" variant={variant} glow={false} />
          Talk instead
        </>
      )}
    </motion.button>
  );
}
