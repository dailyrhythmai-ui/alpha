import { isValidElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";

interface DashCardProps {
  /** Small uppercase eyebrow above the value. */
  label: string;
  /** Big bolded value. */
  value: ReactNode;
  /** Optional subtitle / hint under the value. */
  subtitle?: ReactNode;
  /** Render value in muted style (e.g. "Not set"). */
  muted?: boolean;
  onClick?: () => void;
  className?: string;
  /** @deprecated Foundation cards have no top-right chip. Kept for caller compatibility. */
  icon?: ReactNode;
  /** @deprecated unused. */
  accentBg?: string;
  /** @deprecated all tiles share Foundation's text-lg value size. */
  size?: "md" | "lg";
  /** @deprecated No-op. Pencil affordance removed; tap the card to log/edit. */
  onEdit?: () => void;
  /** Optional footer slot rendered inside the card (below subtitle). */
  footer?: ReactNode;
}

/**
 * Compact 2-column home dash card. Mirrors the Foundation/Platform
 * `Wake Time / Daily Brief` style — eyebrow + bold value + thin subtitle on a
 * standard glass surface.
 */
export function DashCard({
  label,
  value,
  subtitle,
  muted,
  onClick,
  className,
  icon: _icon,
  accentBg: _accentBg,
  size: _size,
  onEdit: _onEdit,
  footer,
}: DashCardProps) {
  const Wrapper: "button" | "div" = onClick ? "button" : "div";
  const isEmpty = muted && (value === "Not set" || value === "" || value == null);
  const displayValue = isEmpty ? "Tap to set up" : value;
  const subtitleIsNode = isValidElement(subtitle);
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "glass-card p-4 text-left w-full overflow-hidden relative flex flex-col",
        onClick && "cursor-pointer transition-transform active:scale-[0.97]",
        isEmpty && "border-dashed border-border/40",
        className,
      )}
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70 line-clamp-2 leading-[1.15]">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-lg font-semibold flex items-center gap-1.5 min-w-0",
          muted ? "text-muted-foreground/60" : "text-foreground",
        )}
      >
        {isEmpty ? <Plus className="h-3.5 w-3.5 shrink-0" /> : null}
        <span className="truncate">{displayValue}</span>
      </p>
      {subtitle ? (
        subtitleIsNode ? (
          <div className="mt-0.5 text-[11px] text-muted-foreground/70 min-w-0">{subtitle}</div>
        ) : (
          <p className="mt-0.5 text-[11px] text-muted-foreground/70 truncate">{subtitle}</p>
        )
      ) : null}
      {footer ? <div className="mt-auto pt-2">{footer}</div> : null}
    </Wrapper>
  );
}
