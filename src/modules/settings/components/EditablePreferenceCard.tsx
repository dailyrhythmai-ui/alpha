import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { JsonValue } from "@/features/onboarding";
import type { EditablePreference } from "@/modules/settings/registry";
import { QuestionField, resolveQuestionKind } from "@/features/questions";
import { GlassSheet } from "@/design-system";
import { TAP_TO_PICK_KINDS } from "@/features/questions/kinds";
import { cn } from "@/lib/utils";

interface Props {
  item: EditablePreference;
  value: JsonValue;
  onChange: (value: JsonValue) => void;
  onCommit?: (value: JsonValue) => void;
}

function formatValue(item: EditablePreference, value: JsonValue): string {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    const labels = value.map(
      (v) => item.options.find((o) => o.value === String(v))?.label ?? String(v),
    );
    if (labels.length === 0) return "";
    if (labels.length === 1) return labels[0];
    return `${labels[0]} +${labels.length - 1}`;
  }
  if (typeof value === "string" || typeof value === "number") {
    const str = String(value);
    const match = item.options.find((o) => o.value === str);
    return match?.label ?? str;
  }
  return "";
}

/**
 * iOS-style row used in the Profile/Settings accordion.
 * Tap to open a GlassSheet with the canonical `QuestionField` editor.
 * Style variations live behind the `QuestionField` `layout` prop — never fork.
 */
export function EditablePreferenceCard({ item, value, onChange, onCommit }: Props) {
  const kind = resolveQuestionKind({ response_type: item.response_type, metadata: item.metadata });
  const [open, setOpen] = useState(false);
  if (!kind) return null;
  const subtitle = typeof item.metadata.subtitle === "string" ? item.metadata.subtitle : undefined;
  const display = formatValue(item, value);
  const isTapKind = TAP_TO_PICK_KINDS.has(kind);
  // For single/toggle/date/time, auto-close after commit. Multi stays open so
  // the user can pick several before swiping down to dismiss.
  const autoCloseOnCommit = isTapKind && kind !== "multi";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition active:bg-primary/5"
      >
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-foreground">
          {item.question_text}
        </span>
        <span
          className={cn(
            "max-w-[55%] truncate text-[13px]",
            display ? "text-muted-foreground" : "text-muted-foreground/50",
          )}
        >
          {display || "Not set"}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
      </button>

      <GlassSheet open={open} onOpenChange={setOpen} title={item.question_text} size="auto">
        <QuestionField
          kind={kind}
          value={value}
          options={item.options}
          subtitle={subtitle}
          onChange={onChange}
          onCommit={(v) => {
            onCommit?.(v);
            if (autoCloseOnCommit) setOpen(false);
          }}
          layout="stacked"
        />
      </GlassSheet>
    </>
  );
}
