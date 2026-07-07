import { type ReactNode } from "react";
import { X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface GlassDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title rendered in the header. */
  title: ReactNode;
  /** Optional supporting description under the title. */
  description?: ReactNode;
  /** Optional leading icon (e.g. AlertTriangle). */
  icon?: ReactNode;
  /** Visual tone — `destructive` tints the icon chip red. */
  tone?: "default" | "destructive";
  /** Sticky footer (Cancel / Confirm etc.). */
  footer?: ReactNode;
  /** Optional extra body content below the description. */
  children?: ReactNode;
  /** Disable close while saving. */
  busy?: boolean;
  /** Surface class overrides. */
  className?: string;
}

/**
 * Centered glass alert dialog. Same surface tokens as `GlassSheet` so it reads
 * as part of the same family. Use for short confirmations and destructive
 * prompts — anything richer should be a `GlassSheet`.
 */
export function GlassDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone = "default",
  footer,
  children,
  busy,
  className,
}: GlassDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => (!o && busy ? undefined : onOpenChange(o))}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="glass-sheet-overlay fixed inset-0 z-[9998] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-200 data-[state=closed]:duration-150" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "glass-sheet-surface fixed left-1/2 top-1/2 z-[10000] w-[calc(100%-2rem)] max-w-[360px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl p-0",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:duration-200 data-[state=closed]:duration-150",
            className,
          )}
        >
          <button
            type="button"
            aria-label="Close"
            onClick={() => !busy && onOpenChange(false)}
            className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full text-foreground/55 transition hover:bg-foreground/8 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>

          <div className={cn("px-5 pt-6 pb-4", icon ? "text-left" : "text-center")}>
            {icon ? (
              <div
                className={cn(
                  "mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border",
                  tone === "destructive"
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : "border-border/40 bg-foreground/5 text-foreground/80",
                )}
              >
                {icon}
              </div>
            ) : null}
            <DialogTitle className="text-[17px] font-semibold leading-snug tracking-tight text-foreground">
              {title}
            </DialogTitle>
            {description ? (
              <DialogDescription className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </DialogDescription>
            ) : null}
            {children ? (
              <div className="mt-3 text-[13px] leading-relaxed text-foreground/85">{children}</div>
            ) : null}
          </div>

          {footer ? (
            <div
              className="border-t px-5 pt-3"
              style={{
                paddingBottom: "max(env(safe-area-inset-bottom), 16px)",
                borderColor: "var(--glass-sheet-header-divider)",
                background: "color-mix(in srgb, var(--glass-sheet-bg) 90%, transparent)",
              }}
            >
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
