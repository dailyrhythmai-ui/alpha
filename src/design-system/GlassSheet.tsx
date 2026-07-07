import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { motion, useDragControls, useReducedMotion, type PanInfo } from "framer-motion";
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * The sheet sits flush at the bottom of the screen and renders ABOVE the
 * bottom nav (high z-index) so it reads as a true iOS-style bottom sheet
 * rather than a card hovering above the nav.
 */

interface GlassSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title rendered in the header. */
  title?: ReactNode;
  /** Optional uppercase label above the title. */
  eyebrow?: string;
  /** Hide the title row entirely (use when caller renders its own header). */
  hideHeader?: boolean;
  /** Header alignment. Defaults to "left" so long titles read cleanly. */
  align?: "left" | "center";
  /** Body content. */
  children: ReactNode;
  /** Sticky footer (Save / Cancel etc.). */
  footer?: ReactNode;
  /** Disable close while saving. */
  busy?: boolean;
  /** Resting height. `auto` hugs content, `comfortable` ~40dvh, `tall` ~70dvh. */
  size?: "auto" | "comfortable" | "tall";
  /** Surface (outer) class overrides — height caps, max-width, etc. */
  className?: string;
  /** Body wrapper class overrides. */
  bodyClassName?: string;
  /** Header wrapper class overrides. */
  headerClassName?: string;
}

/**
 * THE shared bottom-sheet popup. Every popup in the app uses this so the
 * blur, transparency, drag handle, close button, safe-area spacing and
 * backdrop overlay stay consistent. Style is driven by the
 * `--glass-sheet-*` tokens in `src/styles.css`.
 */
export function GlassSheet({
  open,
  onOpenChange,
  title,
  eyebrow,
  hideHeader,
  align = "left",
  children,
  footer,
  busy,
  size = "auto",
  className,
  bodyClassName,
  headerClassName,
}: GlassSheetProps) {
  const centered = align === "center";
  const sizeClass =
    size === "tall" ? "min-h-[70dvh]" : size === "comfortable" ? "min-h-[42dvh]" : "";

  const dragControls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const dragMovedRef = useRef(false);
  const reduceMotion = useReducedMotion();

  const startDrag = (e: ReactPointerEvent) => {
    if (busy) return;
    dragMovedRef.current = false;
    dragControls.start(e);
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    setDragging(false);
    if (info.offset.y > 8 || Math.abs(info.velocity.y) > 100) {
      dragMovedRef.current = true;
    }
    if (busy) return;
    if (info.offset.y > 100 || info.velocity.y > 600) {
      onOpenChange(false);
    }
  };

  const onHandleClick = () => {
    if (busy) return;
    if (dragMovedRef.current) {
      dragMovedRef.current = false;
      return;
    }
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={(o) => (!o && busy ? undefined : onOpenChange(o))}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="glass-sheet-overlay fixed inset-0 z-[9998] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-300 data-[state=closed]:duration-200" />
        <SheetPrimitive.Content onOpenAutoFocus={(e) => e.preventDefault()} asChild>
          <motion.div
            drag={busy ? false : "y"}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.25 }}
            dragMomentum={false}
            onDragStart={() => setDragging(true)}
            onDrag={(_, info) => {
              if (Math.abs(info.offset.y) > 4) dragMovedRef.current = true;
            }}
            onDragEnd={onDragEnd}
            transition={
              reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 32 }
            }
            style={{
              bottom: 0,
              maxHeight: "min(85dvh, 720px)",
              touchAction: "pan-y",
            }}
            className={cn(
              "glass-sheet-surface fixed inset-x-0 z-[10000] mx-auto flex w-full max-w-[480px] flex-col rounded-b-none p-0 sm:max-w-lg",
              "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom data-[state=closed]:duration-260 data-[state=open]:duration-380",
              sizeClass,
              className,
            )}
          >
            {/* Drag handle, primary swipe-down affordance, also tap-to-close. */}
            <div
              role="button"
              tabIndex={busy ? -1 : 0}
              aria-label="Close"
              aria-grabbed={dragging || undefined}
              onPointerDown={startDrag}
              onClick={onHandleClick}
              onKeyDown={(e) => {
                if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (!busy) onOpenChange(false);
                }
              }}
              className="flex shrink-0 cursor-grab justify-center pt-2.5 pb-1 touch-none select-none active:cursor-grabbing focus-visible:outline-none"
              style={{ touchAction: "none" }}
            >
              <span
                className={cn(
                  "rounded-full transition-all",
                  dragging ? "h-[6px] w-12 bg-foreground/45" : "h-[5px] w-10 bg-foreground/25",
                )}
              />
            </div>

            {!hideHeader ? (
              <SheetHeader
                className={cn("shrink-0 px-5 pt-0 pb-2", headerClassName)}
              >
                <div className={cn("min-w-0", centered ? "text-center" : "text-left")}>
                  {eyebrow ? (
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                      {eyebrow}
                    </p>
                  ) : null}
                  <SheetTitle className="text-[18px] font-semibold leading-snug tracking-tight text-foreground">
                    {title}
                  </SheetTitle>
                </div>
                <SheetDescription className="sr-only">
                  {typeof title === "string" ? title : "Sheet"}
                </SheetDescription>
              </SheetHeader>
            ) : null}

            <div
              className={cn("min-h-0 flex-1 overflow-y-auto px-5 pt-3", bodyClassName)}
              style={
                footer
                  ? { paddingBottom: 20 }
                  : { paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }
              }
            >
              {children}
            </div>

            {footer ? (
              <div
                className="shrink-0 border-t px-5 pt-3"
                style={{
                  paddingBottom: "max(env(safe-area-inset-bottom), 16px)",
                  borderColor: "var(--glass-sheet-header-divider)",
                  background: "color-mix(in srgb, var(--glass-sheet-bg) 90%, transparent)",
                }}
              >
                {footer}
              </div>
            ) : null}
          </motion.div>
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </Sheet>
  );
}
