import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface StatusDotProps {
  isSpeaking: boolean;
  visible: boolean;
}

export function StatusDot({ isSpeaking, visible }: StatusDotProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.5 }}
          className="flex items-center gap-1.5"
        >
          <motion.span
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              isSpeaking ? "bg-[hsl(210,80%,55%)]" : "bg-[hsl(25,95%,55%)]",
            )}
          />
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/60">
            {isSpeaking ? "Speaking" : "Listening"}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
