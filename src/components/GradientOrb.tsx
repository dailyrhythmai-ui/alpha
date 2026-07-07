import { memo, forwardRef } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type OrbVariant =
  | "default"
  | "paused"
  | "orange"
  | "purple"
  | "gold"
  | "peach"
  | "magenta"
  | "lavender"
  | "indigo"
  | "grey"
  | "black-blue"
  | "black-green"
  | "blue-red";

interface GradientOrbProps {
  className?: string;
  paused?: boolean;
  glow?: boolean;
  variant?: OrbVariant;
}

const breatheAnimation = { scale: [1, 1.03, 1] };
const breatheTransition = { duration: 6, repeat: Infinity, ease: "easeInOut" as const };

// Palette only — defines what each variant *looks like*. To pick which
// variant a specific agent uses, set `orbVariant` in AGENT_REGISTRY
// (src/modules/agents/registry.ts). Components should never hardcode a
// variant for an agent-owned orb — read it from the registry.
export const variantGradients: Record<OrbVariant, string> = {
  default: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]",
  paused: "bg-gradient-to-br from-[hsl(4,85%,50%)] via-[hsl(25,95%,52%)] to-[hsl(40,92%,50%)]",
  orange: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(25,95%,55%)]",
  purple: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(250,75%,65%)]",
  gold: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(45,90%,55%)]",
  peach: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(20,90%,65%)]",
  magenta: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(330,80%,55%)]",
  lavender: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(270,65%,72%)]",
  indigo: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(255,70%,55%)]",
  grey: "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(220,10%,55%)]",
  "black-blue": "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]",
  "black-green": "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]",
  "blue-red": "bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(0,85%,55%)]",
};

export const GradientOrb = memo(
  forwardRef<HTMLDivElement, GradientOrbProps>(function GradientOrb(
    { className, paused = false, glow = true, variant = "default" },
    ref,
  ) {
    const activeVariant: OrbVariant = paused ? "paused" : variant;
    return (
      <div ref={ref} className={cn("relative flex items-center justify-center", className)}>
        {glow && (
          <div
            className={cn(
              "absolute inset-0 scale-110 rounded-full blur-3xl opacity-40 transition-all duration-700",
              variantGradients[activeVariant],
            )}
          />
        )}
        <motion.div
          animate={breatheAnimation}
          transition={breatheTransition}
          className={cn(
            "h-full w-full rounded-full shadow-2xl transition-all duration-700",
            variantGradients[activeVariant],
          )}
        />
      </div>
    );
  }),
);
