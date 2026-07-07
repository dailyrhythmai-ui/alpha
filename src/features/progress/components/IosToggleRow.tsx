import type { LucideIcon } from "lucide-react";
import { AppToggle } from "@/design-system";

interface IosToggleRowProps {
  icon: LucideIcon | null;
  prompt: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

/**
 * Inline boolean row: prompt on the left, iOS-style toggle on the right.
 * Used for `prg_working_today` / `prg_working_from_home`.
 */
export function IosToggleRow({ icon: Icon, prompt, checked, onChange }: IosToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" /> : null}
        <p className="text-sm font-medium text-foreground/90">{prompt}</p>
      </div>
      <AppToggle checked={checked} onCheckedChange={onChange} aria-label={prompt} />
    </div>
  );
}
