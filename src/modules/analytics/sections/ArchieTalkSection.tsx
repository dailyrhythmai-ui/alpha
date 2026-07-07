import { memo } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { GradientOrb } from "@/components/GradientOrb";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import type { AnalyticsSectionProps } from "../engine-registry";

export const ArchieTalkSection = memo(function ArchieTalkSection(_props: AnalyticsSectionProps) {
  const navigate = useNavigate();
  const { isAgentEnabled } = useEnabledAgents();
  const archieEnabled = isAgentEnabled("analytics_agent");

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.4 }}
      className="flex flex-col items-center gap-4 py-6"
    >
      <span className="text-sm font-medium text-muted-foreground">Talk to archie</span>

      <button
        type="button"
        onClick={() =>
          archieEnabled
            ? navigate({ to: "/agents/$slug", params: { slug: "archie" } })
            : navigate({ to: "/agents" })
        }
        className="group relative flex items-center justify-center"
        aria-label={archieEnabled ? "Talk to archie" : "Enable archie"}
      >
        <GradientOrb
          variant="orange"
          glow={false}
          className={`h-16 w-16 transition-opacity ${
            archieEnabled ? "opacity-80 group-hover:opacity-100" : "opacity-40"
          }`}
        />
      </button>

      <p className="max-w-[220px] text-center text-xs leading-relaxed text-muted-foreground">
        {archieEnabled
          ? "Ask about your week, your wellness, or what to improve first."
          : "Enable archie in Agents to talk about your week and what to improve."}
      </p>

      <span className="inline-block rounded-full border border-border/40 bg-muted/90 px-3 py-1.5 text-center text-[9px] uppercase leading-relaxed tracking-wider text-muted-foreground backdrop-blur-sm">
        pro · personalised coaching
      </span>
    </motion.div>
  );
});
