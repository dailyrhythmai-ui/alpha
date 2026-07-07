import { useEffect, useRef, useState, type ReactNode } from "react";
import { GlassSheet, SheetActions } from "@/design-system";
import type { JsonValue } from "@/features/onboarding/types";
import { QuestionField } from "./QuestionField";
import { needsSaveButton, type QuestionKind } from "./kinds";

interface QuestionPopupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** When provided, renders the standard QuestionField for this kind. */
  kind?: QuestionKind;
  options?: { value: string; label: string }[];
  initialValue?: JsonValue;
  onSave: (value: JsonValue) => Promise<void> | void;
  /** Override the body entirely (e.g. PostcodeLookupSection). */
  body?: (api: {
    draft: JsonValue;
    setDraft: (v: JsonValue) => void;
    commit: (v?: JsonValue) => void;
  }) => ReactNode;
  hideSave?: boolean;
  forceShowSave?: boolean;
  saveLabel?: string;
}

/**
 * Shared bottom-sheet popup for editing questions. Built on `GlassSheet`
 * so the surface, blur, drag handle, close button and safe-area spacing
 * are identical to every other popup in the app.
 */
export function QuestionPopup({
  open,
  onOpenChange,
  title,
  kind,
  options,
  initialValue = null,
  onSave,
  body,
  hideSave,
  forceShowSave,
  saveLabel = "Save",
}: QuestionPopupProps) {
  const [draft, setDraft] = useState<JsonValue>(initialValue);
  const [saving, setSaving] = useState(false);
  const wasOpen = useRef(open);

  useEffect(() => {
    if (open && !wasOpen.current) setDraft(initialValue);
    wasOpen.current = open;
  }, [open, initialValue]);

  const commit = async (override?: JsonValue) => {
    if (saving) return;
    const next = override !== undefined ? override : draft;
    setSaving(true);
    try {
      await onSave(next);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const showSave = forceShowSave
    ? true
    : hideSave
      ? false
      : body
        ? true
        : kind
          ? needsSaveButton(kind)
          : false;

  return (
    <GlassSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      busy={saving}
      footer={
        showSave ? (
          <SheetActions
            onCancel={() => onOpenChange(false)}
            primaryLabel={saveLabel}
            onPrimary={() => void commit()}
            busy={saving}
          />
        ) : null
      }
    >
      {body ? (
        body({ draft, setDraft, commit: (v) => void commit(v) })
      ) : kind ? (
        <QuestionField
          kind={kind}
          value={draft}
          options={options}
          onChange={(v) => setDraft(v)}
          onCommit={(v) => void commit(v)}
          layout="stacked"
          autoFocus
        />
      ) : null}
    </GlassSheet>
  );
}
