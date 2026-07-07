import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ProgressOptionChipProps {
  label: string;
  selected: boolean;
  saving?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  onClick: () => void;
}

/**
 * Unified pill used for progress + onboarding question options.
 * Glass-themed, mobile-first tap target with gradient selected state.
 */
export function ProgressOptionChip({
  label,
  selected,
  saving,
  disabled,
  badge,
  onClick,
}: ProgressOptionChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving || disabled}
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      className={cn(
        "group relative inline-flex h-12 w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border px-4 text-[15px] font-medium backdrop-blur-md transition-all touch-manipulation active:scale-[0.97]",
        selected
          ? "border-transparent bg-gradient-to-br from-[hsl(220,80%,35%)]/85 via-[hsl(200,80%,55%)]/80 to-[hsl(145,72%,42%)]/85 text-white shadow-[0_8px_24px_-12px_hsl(200,80%,55%/0.55)]"
          : "border-border/50 bg-card/55 text-foreground/85 hover:border-primary/30 hover:bg-card/75 hover:text-foreground",
        saving && "animate-pulse opacity-80",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <span className="truncate">{label}</span>
      {badge ? <span className="ml-1 shrink-0">{badge}</span> : null}
    </button>
  );
}
