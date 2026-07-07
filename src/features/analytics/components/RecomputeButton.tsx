import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { triggerAnalyticsRefreshFn } from "@/server/features/analytics/analytics.functions";

export function RecomputeButton({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle() {
    setBusy(true);
    setError(null);
    try {
      await triggerAnalyticsRefreshFn();
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to recompute");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handle}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-full border border-border/40 bg-card/60 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-xl transition disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Recomputing…" : "Recompute"}
      </button>
      {error ? <span className="text-[10px] text-rose-500">{error}</span> : null}
    </div>
  );
}
