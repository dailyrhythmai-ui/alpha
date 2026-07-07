import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface QuestionCardProps {
  prompt: string;
  hint?: ReactNode;
  /** Right-aligned content next to the prompt (e.g. icon, value, chevron). */
  trailing?: ReactNode;
  /** Absolutely-positioned slot, top-right (e.g. future edit/delete). */
  affordance?: ReactNode;
  /** Body content rendered under the prompt (e.g. option pills). */
  children?: ReactNode;
  /** Render as a button (clickable card) instead of a div. */
  onClick?: () => void;
  className?: string;
}

/**
 * Unified glass question card used by Home and Progress.
 * Save confirmations are surfaced via the global sonner Toaster
 * (mounted in src/routes/__root.tsx) — never inline on the card.
 */
export function QuestionCard({
  prompt,
  hint,
  trailing,
  affordance,
  children,
  onClick,
  className,
}: QuestionCardProps) {
  const Wrapper: "button" | "div" = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "glass-card relative w-full overflow-hidden p-4 text-left transition-all",
        "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.10)]",
        onClick &&
          "hover:-translate-y-[1px] hover:shadow-[0_2px_4px_rgba(15,23,42,0.06),0_14px_30px_-12px_rgba(15,23,42,0.16)] active:translate-y-0",
        className,
      )}
    >
      {affordance ? <div className="absolute right-3 top-3 z-10">{affordance}</div> : null}
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-semibold leading-snug text-foreground">
            {prompt}
          </h3>
          {hint ? <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p> : null}
          {children ? <div className="mt-3">{children}</div> : null}
        </div>
        {trailing ? <div className="shrink-0 self-center">{trailing}</div> : null}
      </div>
    </Wrapper>
  );
}
interface SectionHeadingProps {
  label: string;
  count?: number;
  icon?: ReactNode;
  accentBg?: string;
  /** "flat" = plain Foundation-style uppercase eyebrow (default).
   *  "chip" = legacy icon + count badge variant. */
  variant?: "flat" | "chip";
}

export function SectionHeading({
  label,
  count,
  icon,
  accentBg,
  variant = "flat",
}: SectionHeadingProps) {
  if (variant === "flat") {
    return (
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/60">
        {label}
      </p>
    );
  }
  return (
    <div className="flex items-center justify-between px-1">
      <div className="flex items-center gap-2">
        {icon ? (
          <span
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-lg",
              accentBg ?? "bg-muted/40",
            )}
          >
            {icon}
          </span>
        ) : null}
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </h2>
      </div>
      {typeof count === "number" ? (
        <span className="text-[10px] font-medium text-muted-foreground/70">
          {count} {count === 1 ? "item" : "items"}
        </span>
      ) : null}
    </div>
  );
}
