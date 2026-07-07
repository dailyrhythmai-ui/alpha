import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Foundation-style row inside a SectionPanel.
 *  - "inline"  → label left, control right (yes/no, time, number, etc).
 *  - "stacked" → label above, control below full width (chips, multi).
 */
export function ProgressFieldRow({
  label,
  layout = "inline",
  children,
}: {
  label: string;
  layout?: "inline" | "stacked";
  children: ReactNode;
}) {
  if (layout === "stacked") {
    return (
      <div className="py-1">
        <p className="mb-3 text-xs font-medium text-muted-foreground">{label}</p>
        <div>{children}</div>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <p className="min-w-0 flex-1 text-xs font-medium text-muted-foreground">{label}</p>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function ProgressDivider({ className }: { className?: string }) {
  return <div className={cn("border-t border-border/30", className)} />;
}
