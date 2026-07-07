import { type ElementType, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSheetListGroup } from "./SheetListGroup";

interface SheetListRowProps {
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  selected?: boolean;
  /** Show check on the right when selected. */
  showCheck?: boolean;
  /** Replace the right adornment entirely (e.g. toggle). */
  rightSlot?: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  as?: "button" | "div";
}

/**
 * Shared full-width row used inside GlassSheet popups for option lists,
 * toggles and selectable choices. Soft white-tint selected state — no
 * bright gradient. Style tokens: `--glass-sheet-row-*` in `src/styles.css`.
 */
export function SheetListRow({
  label,
  description,
  icon,
  selected,
  showCheck = true,
  rightSlot,
  disabled,
  onClick,
  className,
  as = "button",
}: SheetListRowProps) {
  const Comp = as as ElementType;
  const interactive = as === "button";
  const group = useSheetListGroup();
  const inGroup = group !== null;

  // Role + ARIA selection semantics derived from the group context.
  // - radiogroup → role=radio + aria-checked
  // - menu       → role=menuitemcheckbox + aria-checked (when selectable)
  // - group/none → aria-pressed (toggle button semantics)
  const ariaProps: Record<string, unknown> = {};
  if (interactive) {
    if (group?.role === "radiogroup") {
      ariaProps.role = "radio";
      ariaProps["aria-checked"] = !!selected;
    } else if (group?.role === "menu") {
      ariaProps.role = "menuitemcheckbox";
      ariaProps["aria-checked"] = !!selected;
    } else {
      ariaProps["aria-pressed"] = !!selected;
    }
    if (disabled) ariaProps["aria-disabled"] = true;
  }

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]";

  if (inGroup) {
    return (
      <Comp
        {...(interactive
          ? { type: "button", onClick, disabled, "data-sheet-list-row": "", ...ariaProps }
          : {})}
        className={cn(
          "group flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition-colors",
          interactive && "touch-manipulation cursor-pointer",
          interactive && focusRing,
          selected ? "font-semibold text-primary" : "text-foreground/85 hover:bg-foreground/[0.05]",
          disabled && "opacity-60",
          className,
        )}
        style={
          selected
            ? { background: "color-mix(in srgb, var(--primary) 10%, transparent)" }
            : undefined
        }
      >
        {icon ? (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center text-foreground/70">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium leading-tight">{label}</span>
          {description ? (
            <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
              {description}
            </span>
          ) : null}
        </span>
        {rightSlot !== undefined ? (
          rightSlot
        ) : selected && showCheck ? (
          <Check className="h-[18px] w-[18px] shrink-0 text-[var(--primary)]" strokeWidth={2.5} />
        ) : null}
      </Comp>
    );
  }
  return (
    <Comp
      {...(interactive ? { type: "button", onClick, disabled, ...ariaProps } : {})}
      className={cn(
        "group flex min-h-12 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all",
        interactive && "touch-manipulation active:scale-[0.99] cursor-pointer",
        interactive && focusRing,
        selected
          ? "border-primary/30 bg-primary/10 font-semibold text-primary"
          : "border-[var(--glass-sheet-row-border)] bg-[var(--glass-sheet-row-bg)] text-foreground/85 hover:border-primary/20 hover:bg-foreground/[0.04]",
        disabled && "opacity-60",
        className,
      )}
    >
      {icon ? (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-foreground/70">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium leading-tight">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
      {rightSlot !== undefined ? (
        rightSlot
      ) : selected && showCheck ? (
        <Check className="h-[18px] w-[18px] shrink-0 text-[var(--primary)]" strokeWidth={2.5} />
      ) : null}
    </Comp>
  );
}
