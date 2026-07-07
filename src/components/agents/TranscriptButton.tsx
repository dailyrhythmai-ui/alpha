import { motion } from "framer-motion";
import { FileText } from "lucide-react";

interface TranscriptButtonProps {
  onClick: () => void;
  unreadCount?: number;
}

export function TranscriptButton({ onClick, unreadCount = 0 }: TranscriptButtonProps) {
  const hasUnread = unreadCount > 0;
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55 }}
      onClick={onClick}
      className="relative mt-6 flex items-center gap-2 rounded-full border border-border/30 bg-card/60 backdrop-blur-md px-4 py-2 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all"
      aria-label="Open transcript"
    >
      <FileText className="h-3.5 w-3.5" />
      Transcript
      {hasUnread && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary shadow-[0_0_0_2px_hsl(var(--background))]"
        />
      )}
    </motion.button>
  );
}
