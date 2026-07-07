/**
 * NextNotificationChip — small "Next check-in in 2h 14m" pill used on the
 * Wellbeing and Habit home cards. Mirrors the countdown treatment on
 * SupportHomeCard so all three agents read the same.
 *
 * Hides when `nextAt` is null or invalid.
 */
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";

function formatDelta(diffMs: number): string {
  if (diffMs <= 0) return "any moment";
  const totalSec = Math.floor(diffMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs >= 1) return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  if (mins >= 1) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

export function NextNotificationChip({
  nextAt,
  label = "Next notification in",
  className,
}: {
  nextAt: string | null;
  label?: string;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!nextAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nextAt]);

  if (!nextAt) return null;
  const target = new Date(nextAt).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - now;

  return (
    <div
      className={
        "flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 backdrop-blur-sm " +
        (className ?? "")
      }
    >
      <span className="flex items-center gap-1.5 text-[10px] text-white/60">
        <Bell className="h-3 w-3" aria-hidden />
        {label}
      </span>
      <span className="text-[11px] font-semibold tabular-nums text-white">
        {formatDelta(diff)}
      </span>
    </div>
  );
}