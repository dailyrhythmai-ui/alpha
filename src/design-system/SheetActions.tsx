import { type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { AppButton } from "./AppButton";
import { cn } from "@/lib/utils";

interface SheetActionsProps {
  /** Cancel button label. Defaults to "Cancel". */
  cancelLabel?: ReactNode;
  onCancel: () => void;
  /** Primary action label. */
  primaryLabel: ReactNode;
  onPrimary: () => void;
  /** Visual tone of the primary button. */
  tone?: "default" | "destructive";
  /** Disable the primary action without showing a spinner. */
  primaryDisabled?: boolean;
  /** Show a spinner on the primary and disable both buttons. */
  busy?: boolean;
  /** Hide the cancel button entirely (single-action sheets). */
  hideCancel?: boolean;
  /**
   * Optional left-aligned tertiary action (e.g. "Delete" inside an edit
   * sheet). Renders as a low-emphasis link-style button so it never
   * competes with the primary action.
   */
  secondaryLabel?: ReactNode;
  onSecondary?: () => void;
  secondaryTone?: "default" | "destructive";
  className?: string;
}

/**
 * Standard footer row used inside `GlassSheet` / `GlassDialog`. Locks tap-target
 * height, spacing and the visual hierarchy between cancel and primary so every
 * popup feels the same.
 */
export function SheetActions({
  cancelLabel = "Cancel",
  onCancel,
  primaryLabel,
  onPrimary,
  tone = "default",
  primaryDisabled,
  busy,
  hideCancel,
  secondaryLabel,
  onSecondary,
  secondaryTone = "destructive",
  className,
}: SheetActionsProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      {secondaryLabel && onSecondary ? (
        <button
          type="button"
          onClick={onSecondary}
          disabled={busy}
          className={cn(
            "h-12 shrink-0 rounded-full px-4 text-sm font-medium transition active:scale-[0.98] disabled:opacity-40",
            secondaryTone === "destructive"
              ? "text-destructive hover:bg-destructive/10"
              : "text-foreground/70 hover:bg-foreground/8",
          )}
        >
          {secondaryLabel}
        </button>
      ) : null}
      {!hideCancel ? (
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-12 flex-1 rounded-full px-5 text-sm font-medium text-foreground/70 transition active:scale-[0.98] hover:bg-foreground/8 disabled:opacity-50"
        >
          {cancelLabel}
        </button>
      ) : null}
      {tone === "destructive" ? (
        <button
          type="button"
          onClick={onPrimary}
          disabled={busy || primaryDisabled}
          className={cn(
            "h-12 min-w-0 rounded-full border border-destructive/40 bg-destructive/15 px-5 text-sm font-semibold text-destructive transition active:scale-[0.98] hover:bg-destructive/25 disabled:cursor-not-allowed disabled:opacity-50",
            hideCancel ? "w-full" : "flex-[1.4]",
          )}
        >
          {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : primaryLabel}
        </button>
      ) : (
        <AppButton
          variant="glass"
          onClick={onPrimary}
          disabled={busy || primaryDisabled}
          className={cn("h-12 min-w-0 rounded-full text-sm", hideCancel ? "w-full" : "flex-[1.4]")}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : primaryLabel}
        </AppButton>
      )}
    </div>
  );
}
