import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SheetSectionProps {
  /** Optional small uppercase label above the content. */
  eyebrow?: string;
  children: ReactNode;
  /** Visual tone — `accent` tints with the primary colour. */
  tone?: "default" | "accent";
  className?: string;
}

/**
 * Token-based content card for use inside `GlassSheet` bodies. Use this
 * instead of ad-hoc gradients so in-sheet sections read as part of the
 * glass surface family.
 */
export function SheetSection({
  eyebrow,
  children,
  tone = "default",
  className,
}: SheetSectionProps) {
  return (
    <div
      className={cn("rounded-2xl border p-4", className)}
      style={
        tone === "accent"
          ? {
              background: "color-mix(in srgb, var(--primary) 10%, transparent)",
              borderColor: "color-mix(in srgb, var(--primary) 22%, transparent)",
            }
          : {
              background: "var(--glass-sheet-section-bg)",
              borderColor: "var(--glass-sheet-section-border)",
            }
      }
    >
      {eyebrow ? (
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
          {eyebrow}
        </p>
      ) : null}
      {children}
    </div>
  );
}
