import { motion } from "framer-motion";
import { Mic, Type } from "lucide-react";
import { GradientOrb } from "@/components/GradientOrb";
import { onbIconColor } from "../theme";

export function ModeSelector({ onSelect }: { onSelect: (mode: "voice" | "manual") => void }) {
  const modes = [
    { mode: "voice" as const, label: "Talk with aria", icon: Mic },
    { mode: "manual" as const, label: "Tap and type", icon: Type },
  ];
  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-background px-6">
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8 }}
        >
          <GradientOrb className="h-64 w-64 sm:h-80 sm:w-80" />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex w-full flex-col items-center text-center"
        >
          <p className="text-xs text-muted-foreground/60">set up your daily rhythm</p>
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">
            How would you like to get started?
          </p>
          <div className="mt-8 flex w-full items-center justify-center gap-3">
            {modes.map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                onClick={() => onSelect(mode)}
                className="group inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-3 text-foreground/70 transition hover:bg-accent hover:text-foreground active:scale-[0.97]"
              >
                <Icon className={`h-4 w-4 ${onbIconColor}`} />
                <span className="text-xs font-medium">{label}</span>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
