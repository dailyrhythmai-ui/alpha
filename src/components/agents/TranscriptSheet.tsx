import { useEffect, useRef } from "react";
import { GlassSheet } from "@/design-system";

interface TranscriptSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lines: string[];
  agentDisplayName: string;
}

export function TranscriptSheet({
  open,
  onOpenChange,
  lines,
  agentDisplayName,
}: TranscriptSheetProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
    });
  }, [open, lines.length]);

  return (
    <GlassSheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={`${agentDisplayName} · ${lines.length} ${lines.length === 1 ? "line" : "lines"}`}
      title="Transcript"
      className="max-h-[75dvh]"
    >
      <div ref={scrollerRef} className="space-y-1.5">
        {lines.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground/60">
            Transcript will appear here as you talk.
          </p>
        ) : (
          lines.map((line, i) => (
            <p key={i} className="text-xs leading-relaxed text-muted-foreground text-left">
              {line}
            </p>
          ))
        )}
      </div>
    </GlassSheet>
  );
}
