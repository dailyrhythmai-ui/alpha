import { useState } from "react";
import { motion } from "framer-motion";
import { Brain, LifeBuoy, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GradientOrb } from "@/components/GradientOrb";
import { AGENT_REGISTRY, type AgentId } from "@/modules/agents/registry";
import { GlassSheet } from "@/design-system/GlassSheet";
import { AppToggle } from "@/design-system/AppToggle";
import { SupportHomeCard } from "@/features/support";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getMemoryEnabled, setMemoryEnabled } from "@/server/features/memory.functions";

const pillBase =
  "flex items-center gap-2 rounded-full border border-border/30 bg-card/60 backdrop-blur-md px-3.5 py-2 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all disabled:opacity-60 disabled:cursor-not-allowed";

interface AgentQuickActionsProps {
  agentKey: AgentId;
  mode: "voice" | "text";
  onToggleMode: () => void;
  /** Show the Daily support + Memory pills. Only true for the main Aria agent today. */
  showExtras?: boolean;
}

export function AgentQuickActions({
  agentKey,
  mode,
  onToggleMode,
  showExtras = false,
}: AgentQuickActionsProps) {
  const orbVariant = AGENT_REGISTRY[agentKey].orbVariant;
  const [supportOpen, setSupportOpen] = useState(false);
  const queryClient = useQueryClient();

  const supportEnabled = agentKey === "main_agent" || agentKey === "support_agent";

  const memoryQuery = useQuery({
    queryKey: ["memory_enabled"],
    queryFn: async () => {
      const res = await callAuthedServerFn(getMemoryEnabled);
      return res?.enabled ?? true;
    },
    enabled: showExtras,
    staleTime: 60_000,
  });

  const memoryMutation = useMutation({
    mutationFn: async (next: boolean) => {
      const res = await callAuthedServerFn(setMemoryEnabled, { data: { enabled: next } });
      return res?.enabled ?? next;
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ["memory_enabled"] });
      const prev = queryClient.getQueryData<boolean>(["memory_enabled"]);
      queryClient.setQueryData(["memory_enabled"], next);
      return { prev };
    },
    onError: (_err, _next, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(["memory_enabled"], ctx.prev);
      }
      toast.error("Could not update memory preference");
    },
    onSuccess: (enabled) => {
      toast.success(enabled ? "Memory on, Aria will remember" : "Memory off, nothing stored");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["memory_enabled"] });
    },
  });

  const memoryEnabled = memoryQuery.data ?? true;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      className="mt-6 flex flex-wrap items-center justify-center gap-2"
    >
      {showExtras && (
        supportEnabled ? (
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className={pillBase}
            aria-label="Daily support"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Daily support
          </button>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-label="Daily support coming soon"
            title="Coming soon, per-agent phone number not configured yet"
            className="flex items-center gap-2 rounded-full border border-border/30 bg-card/60 backdrop-blur-md px-3.5 py-2 text-xs text-muted-foreground opacity-60 cursor-not-allowed"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Daily support
          </button>
        )
      )}

      <button
        type="button"
        onClick={onToggleMode}
        disabled={agentKey === "roxy_agent"}
        title={agentKey === "roxy_agent" ? "Voice only, text mode not available" : undefined}
        className={pillBase}
      >
        {mode === "voice" ? (
          <>
            <MessageSquare className="h-3.5 w-3.5" />
            Type instead
          </>
        ) : (
          <>
            <GradientOrb className="h-4 w-4" variant={orbVariant} glow={false} />
            Talk instead
          </>
        )}
      </button>

      {showExtras && (
        <div
          className={pillBase + " gap-2.5 pr-2 opacity-60 cursor-not-allowed"}
          aria-label="Memory coming soon"
          aria-disabled="true"
        >
          <Brain className="h-3.5 w-3.5" />
          <span>Memory coming soon</span>
          <AppToggle
            checked={false}
            onCheckedChange={() => {}}
            disabled
            aria-label="Memory coming soon"
          />
        </div>
      )}

      {showExtras && supportEnabled && (
        <GlassSheet
          open={supportOpen}
          onOpenChange={setSupportOpen}
          title="Daily support"
          size="auto"
        >
          <div className="pb-2">
            <SupportHomeCard />
          </div>
        </GlassSheet>
      )}
    </motion.div>
  );
}