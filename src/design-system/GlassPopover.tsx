import { type ReactNode } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";

interface GlassPopoverProps {
  /** Anchor element. Wrapped in `Popover.Trigger asChild`. */
  trigger: ReactNode;
  /** Body content. */
  children: ReactNode;
  /** Controlled open state (optional — Radix manages state if omitted). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Side of the trigger to render on. Defaults to "bottom". */
  side?: "top" | "right" | "bottom" | "left";
  /** Alignment along the side. Defaults to "center". */
  align?: "start" | "center" | "end";
  /** Pixel offset from the trigger. Defaults to 8. */
  sideOffset?: number;
  /** Match the trigger's width (useful for inline pickers). */
  matchTriggerWidth?: boolean;
  /** Surface class overrides — sizing, padding, etc. */
  className?: string;
}

/**
 * Anchored glass popover. No overlay, no modal trap — use for transient menus,
 * info bubbles and small inline pickers. Anything that needs a backdrop or
 * scrolling form belongs in `GlassSheet` / `GlassDialog`.
 */
export function GlassPopover({
  trigger,
  children,
  open,
  onOpenChange,
  side = "bottom",
  align = "center",
  sideOffset = 8,
  matchTriggerWidth,
  className,
}: GlassPopoverProps) {
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          style={matchTriggerWidth ? { width: "var(--radix-popover-trigger-width)" } : undefined}
          className={cn(
            "glass-sheet-surface z-[10000] max-w-[min(calc(100vw-1.5rem),320px)] rounded-2xl p-2 outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:duration-150 data-[state=closed]:duration-100",
            className,
          )}
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
