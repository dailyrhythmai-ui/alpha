import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface AppToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/**
 * Standard toggle switch used everywhere in the app.
 * Wraps shadcn `Switch` so size / colours stay consistent.
 */
export function AppToggle({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...rest
}: AppToggleProps) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={cn("data-[state=checked]:bg-primary", className)}
      aria-label={rest["aria-label"]}
    />
  );
}
