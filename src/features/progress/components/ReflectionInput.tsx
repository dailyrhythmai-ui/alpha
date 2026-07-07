import { useEffect, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ReflectionInputProps {
  value: string;
  onSave: (next: string | null) => void | Promise<void>;
  placeholder?: string;
  lastSavedAt?: string;
}

/**
 * Textarea with a draft + explicit Save button. Save → 2s "✓ Saved" pulse.
 */
export function ReflectionInput({ value, onSave, placeholder, lastSavedAt }: ReflectionInputProps) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleSave = async () => {
    await onSave(draft.trim() ? draft : null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-3">
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder ?? "Write about your day, what you did, or anything on your mind."}
        className="min-h-[100px] resize-none border-border/30 bg-muted/40 text-sm placeholder:text-muted-foreground/60"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all active:scale-[0.95]",
            saved
              ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-400/30 dark:text-emerald-300"
              : "bg-primary/15 text-primary ring-1 ring-primary/20 hover:bg-primary/20",
          )}
        >
          {saved ? "Saved" : "Save"}
        </button>
        {lastSavedAt && value.trim() ? (
          <span className="text-[11px] tabular-nums text-muted-foreground/80">
            · saved{" "}
            {new Date(lastSavedAt).toLocaleTimeString(undefined, {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        ) : null}
      </div>
    </div>
  );
}
