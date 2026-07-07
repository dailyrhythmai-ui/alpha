import { Loader2 } from "lucide-react";

export function SaveButton({
  dirty,
  saving,
  onClick,
}: {
  dirty: boolean;
  saving: boolean;
  onClick: () => void;
}) {
  // Inline (not fixed): renders exactly where the parent places it — i.e.
  // above the Account section in ProfileEditor — and scrolls with the page
  // instead of following the viewport bottom.
  return (
    <div className="my-4">
      <button
        type="button"
        onClick={onClick}
        disabled={!dirty || saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-45"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {saving ? "Saving changes…" : dirty ? "Save changes" : "Everything saved"}
      </button>
    </div>
  );
}
