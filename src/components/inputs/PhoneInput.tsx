/**
 * PhoneInput — the canonical phone-number control. Reuses the shared rule
 * from `@/lib/phone` (also used by the server) so every surface — Profile,
 * Onboarding, Support cards, Quick edit — emits the same
 * `+<country><digits>` shape and there is exactly one place to extend the
 * country list or tweak validation.
 *
 * Two visual modes:
 *  - default: framed "Phone" card (header + helper text), used by Profile
 *  - compact: just the picker + input, used inside flows where the parent
 *    surface already provides context (Onboarding, Support cards)
 */
import { useMemo } from "react";
import { Phone } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { COUNTRY_CODES, joinPhone, splitPhone } from "@/lib/phone";

export function PhoneInput({
  value,
  onChange,
  compact = false,
}: {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  /**
   * When true, render without the framed card chrome. Use inside flows like
   * Onboarding or the Support cards where the surrounding card already
   * provides context.
   */
  compact?: boolean;
}) {
  const parts = useMemo(() => splitPhone(value), [value]);

  function update(code: string, local: string) {
    onChange(joinPhone(code, local));
  }

  const grid = (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <Select value={parts.code} onValueChange={(code) => update(code, parts.local)}>
        <SelectTrigger className="h-12 rounded-2xl bg-background/70">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {COUNTRY_CODES.map((country) => (
            <SelectItem key={country.code} value={country.code}>
              {country.label} {country.code}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        className="h-12 rounded-2xl bg-background/70"
        value={parts.local}
        onChange={(event) => update(parts.code, event.target.value)}
        placeholder="7700 900000"
        inputMode="tel"
      />
    </div>
  );

  if (compact) return grid;

  return (
    <div className="rounded-3xl border border-primary/20 bg-primary/10 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Phone className="h-4 w-4 text-primary" />
        Phone
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Your phone number is used for Message, WhatsApp and call delivery.
      </p>
      <div className="mt-3">{grid}</div>
    </div>
  );
}
