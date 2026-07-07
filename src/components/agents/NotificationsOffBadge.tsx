import { BellOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Small pill shown on agent home cards (Wake/Habit/Meditation/Support) when
 * the user has a routine for that agent but its notification channel is
 * paused/disabled. Visual contract is "muted, on dark gradient" — matches
 * the existing white/10 badges already used on those cards.
 */
export function NotificationsOffBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-white/65 backdrop-blur-sm",
        className,
      )}
      title="Notifications disabled for this agent"
    >
      <BellOff className="h-2.5 w-2.5" aria-hidden />
      Off
    </span>
  );
}
