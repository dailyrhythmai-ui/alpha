import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { PhoneInput } from "@/components/inputs/PhoneInput";
import type { JsonValue } from "@/features/onboarding/types";
import { ProgressOptionChip } from "@/features/progress/components/ProgressOptionChip";
import { SheetListGroup, SheetListRow } from "@/design-system";
import type { QuestionKind } from "./kinds";
import { cn } from "@/lib/utils";

export type QuestionFieldLayout = "compact" | "stacked";

interface QuestionFieldProps {
  kind: QuestionKind;
  value: JsonValue;
  /** Choice options (for single/multi). */
  options?: { value: string; label: string }[];
  /** Per-option metadata (disabled state, trailing badge like a Pro pill). */
  optionMeta?: Record<string, { disabled?: boolean; badge?: ReactNode }>;
  /** Live updates while the user is editing (typed inputs). */
  onChange: (value: JsonValue) => void;
  /** Final commit — fires on tap for tap-to-pick kinds, on time-wheel commit, etc. */
  onCommit?: (value: JsonValue) => void;
  autoFocus?: boolean;
  placeholder?: string;
  /** Optional helper copy rendered above the input. */
  subtitle?: string;
  /**
   * Visual rhythm:
   *  - "compact" (default) → wrap chips inline, used by Home + Progress.
   *  - "stacked"           → full-width grid chips + larger inputs, used by Onboarding.
   */
  layout?: QuestionFieldLayout;
}

function asString(v: JsonValue): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function asArray(v: JsonValue): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

/**
 * Module-scope wrapper. MUST live outside `QuestionField` so its component
 * type is stable across renders — if it were defined inside the render body,
 * every keystroke would unmount + remount the underlying input/textarea
 * (that was the "one letter at a time" Reflection bug).
 */
function FieldWrap({ subtitle, children }: { subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-3">
      {subtitle ? (
        <p className="text-[12px] leading-relaxed text-muted-foreground/80">{subtitle}</p>
      ) : null}
      {children}
    </div>
  );
}

/**
 * THE ONLY input renderer for questions in the app.
 *
 * Used by Home (popup), Progress (inline + popup) and Onboarding (stacked).
 * Behaviour for each `kind` is defined here once. Style variations live behind
 * the `layout` prop — never fork this component.
 *
 * Rules (do not break):
 *   1. Pure renderer. No data fetching, no save logic, no toasts.
 *   2. No surface-specific behaviour (no auto-advance — that lives in QuestionStep).
 *   3. No knowledge of routines / preferences / profile columns — those are
 *      bridged in `src/modules/settings/routineAdapter.ts` and the QuickEditSheet.
 *   4. Add a new input type? Add a `QuestionKind` + alias in `kinds.ts` and a
 *      branch here. That's it — every surface picks it up automatically.
 */
export function QuestionField({
  kind,
  value,
  options = [],
  optionMeta,
  onChange,
  onCommit,
  autoFocus,
  placeholder,
  subtitle,
  layout = "compact",
}: QuestionFieldProps) {
  const stacked = layout === "stacked";

  // ── Yes / No ─────────────────────────────────────────────────────────────
  if (kind === "toggle") {
    const isYes = value === true || value === "true";
    const isNo = value === false || value === "false";
    const pick = (v: boolean) => {
      onChange(v);
      onCommit?.(v);
    };
    if (stacked) {
      return (
        <FieldWrap subtitle={subtitle}>
          <SheetListGroup>
            <SheetListRow label="Yes" selected={isYes} onClick={() => pick(true)} />
            <SheetListRow label="No" selected={isNo} onClick={() => pick(false)} />
          </SheetListGroup>
        </FieldWrap>
      );
    }
    return (
      <FieldWrap subtitle={subtitle}>
        <div className="flex flex-wrap gap-2">
          <ProgressOptionChip label="Yes" selected={isYes} onClick={() => pick(true)} />
          <ProgressOptionChip label="No" selected={isNo} onClick={() => pick(false)} />
        </div>
      </FieldWrap>
    );
  }

  // ── Single choice ────────────────────────────────────────────────────────
  if (kind === "single") {
    const current = asString(value);
    if (stacked) {
      return (
        <FieldWrap subtitle={subtitle}>
          <SheetListGroup>
            {options.map((opt) => {
              const meta = optionMeta?.[opt.value];
              return (
                <SheetListRow
                  key={opt.value}
                  label={opt.label}
                  selected={current === opt.value}
                  disabled={meta?.disabled}
                  rightSlot={meta?.badge}
                  onClick={() => {
                    if (meta?.disabled) return;
                    onChange(opt.value);
                    onCommit?.(opt.value);
                  }}
                />
              );
            })}
          </SheetListGroup>
        </FieldWrap>
      );
    }
    return (
      <FieldWrap subtitle={subtitle}>
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const meta = optionMeta?.[opt.value];
            return (
              <ProgressOptionChip
                key={opt.value}
                label={opt.label}
                selected={current === opt.value}
                disabled={meta?.disabled}
                badge={meta?.badge}
                onClick={() => {
                  if (meta?.disabled) return;
                  onChange(opt.value);
                  onCommit?.(opt.value);
                }}
              />
            );
          })}
        </div>
      </FieldWrap>
    );
  }

  // ── Multi choice ─────────────────────────────────────────────────────────
  if (kind === "multi") {
    const current = asArray(value);
    if (stacked) {
      return (
        <FieldWrap subtitle={subtitle}>
          <SheetListGroup role="group" aria-label="Select all that apply">
            {options.map((opt) => {
              const isSel = current.includes(opt.value);
              const meta = optionMeta?.[opt.value];
              return (
                <SheetListRow
                  key={opt.value}
                  label={opt.label}
                  selected={isSel}
                  disabled={meta?.disabled}
                  rightSlot={meta?.badge}
                  onClick={() => {
                    if (meta?.disabled) return;
                    const next = isSel
                      ? current.filter((v) => v !== opt.value)
                      : [...current, opt.value];
                    onChange(next);
                    onCommit?.(next);
                  }}
                />
              );
            })}
          </SheetListGroup>
        </FieldWrap>
      );
    }
    return (
      <FieldWrap subtitle={subtitle}>
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const isSel = current.includes(opt.value);
            const meta = optionMeta?.[opt.value];
            return (
              <ProgressOptionChip
                key={opt.value}
                label={opt.label}
                selected={isSel}
                disabled={meta?.disabled}
                badge={meta?.badge}
                onClick={() => {
                  if (meta?.disabled) return;
                  const next = isSel
                    ? current.filter((v) => v !== opt.value)
                    : [...current, opt.value];
                  onChange(next);
                  onCommit?.(next);
                }}
              />
            );
          })}
        </div>
      </FieldWrap>
    );
  }

  // ── Time wheel ───────────────────────────────────────────────────────────
  if (kind === "time") {
    return (
      <FieldWrap subtitle={subtitle}>
        <TimeWheel
          value={asString(value)}
          onChange={(v) => onChange(v)}
          onCommit={(v) => onCommit?.(v)}
          allowClear
        />
      </FieldWrap>
    );
  }

  // ── Date ─────────────────────────────────────────────────────────────────
  if (kind === "date") {
    return (
      <FieldWrap subtitle={subtitle}>
        <Input
          type="date"
          value={asString(value)}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target.value) onCommit?.(e.target.value);
          }}
        />
      </FieldWrap>
    );
  }

  // ── Number ───────────────────────────────────────────────────────────────
  if (kind === "number") {
    return (
      <FieldWrap subtitle={subtitle}>
        <Input
          type="number"
          inputMode="numeric"
          value={asString(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          autoFocus={autoFocus}
          placeholder={placeholder}
        />
      </FieldWrap>
    );
  }

  // ── Phone ────────────────────────────────────────────────────────────────
  // Reuses the canonical <PhoneInput> from settings — country-code picker +
  // local digits — so every phone field in the app emits the same
  // `+<country><digits>` shape that the server's sanitizePhone rule requires.
  if (kind === "phone") {
    const current = asString(value);
    return (
      <FieldWrap subtitle={subtitle}>
        <PhoneInput
          compact
          value={current || null}
          onChange={(v) => {
            const next = v ?? "";
            onChange(next);
            if (next) onCommit?.(next);
          }}
        />
      </FieldWrap>
    );
  }

  // ── Postcode ─────────────────────────────────────────────────────────────
  if (kind === "postcode") {
    return (
      <FieldWrap subtitle={subtitle}>
        <Input
          value={asString(value)}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          autoFocus={autoFocus}
          placeholder={placeholder ?? "Postcode"}
        />
      </FieldWrap>
    );
  }

  // ── Long text ────────────────────────────────────────────────────────────
  if (kind === "long_text") {
    return (
      <FieldWrap subtitle={subtitle}>
        <Textarea
          value={asString(value)}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          placeholder={placeholder ?? "Type here…"}
          className="min-h-[140px] max-h-[28dvh] resize-none"
        />
      </FieldWrap>
    );
  }

  // ── Short text (default) ─────────────────────────────────────────────────
  return (
    <FieldWrap subtitle={subtitle}>
      <Input
        value={asString(value)}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        placeholder={placeholder ?? "Type here…"}
      />
    </FieldWrap>
  );
}
