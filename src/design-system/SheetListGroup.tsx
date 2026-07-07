import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type GroupRole = "radiogroup" | "group" | "menu";

interface SheetListGroupContextValue {
  role: GroupRole;
}

const SheetListGroupContext = createContext<SheetListGroupContextValue | null>(null);

export function useSheetListGroup() {
  return useContext(SheetListGroupContext);
}

/** Back-compat helper used by `SheetListRow` to detect grouped rendering. */
export function useInSheetListGroup() {
  return useContext(SheetListGroupContext) !== null;
}

interface SheetListGroupProps {
  children: ReactNode;
  className?: string;
  /**
   * ARIA role applied to the group. Defaults to `radiogroup` (single-select),
   * which sets each row's role to `radio` and uses `aria-checked` semantics.
   * Use `group` for multi-select / settings rows (`aria-pressed`) and `menu`
   * for nav menus (`menuitem`).
   */
  role?: GroupRole;
  /** Accessible label when the group is not described by a visible header. */
  "aria-label"?: string;
  /** Reference to the element labelling this group (e.g. the sheet title id). */
  "aria-labelledby"?: string;
}

function getRowButtons(root: HTMLElement | null) {
  if (!root) return [] as HTMLButtonElement[];
  return Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      'button[data-sheet-list-row]:not([disabled]):not([aria-disabled="true"])',
    ),
  );
}

/**
 * Wraps `SheetListRow`s in a single rounded card with hairline dividers
 * between rows — the iOS settings list pattern. Provides ARIA role context,
 * a visible focus ring on each row and roving-tabindex keyboard navigation
 * (Up/Down/Home/End) so option pickers are usable from the keyboard.
 */
export function SheetListGroup({
  children,
  className,
  role = "radiogroup",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SheetListGroupProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);

  // Roving tabindex: only one row is in the tab sequence at a time.
  // The "primary" row is whichever button has aria-checked / aria-pressed = true,
  // falling back to the first enabled row.
  useEffect(() => {
    const apply = () => {
      const rows = getRowButtons(innerRef.current);
      if (rows.length === 0) return;
      const primary =
        rows.find(
          (b) =>
            b.getAttribute("aria-checked") === "true" || b.getAttribute("aria-pressed") === "true",
        ) ?? rows[0];
      for (const r of rows) r.tabIndex = r === primary ? 0 : -1;
    };
    apply();
    if (!innerRef.current) return;
    const obs = new MutationObserver(apply);
    obs.observe(innerRef.current, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-checked", "aria-pressed", "disabled", "aria-disabled"],
      childList: true,
    });
    return () => obs.disconnect();
  }, [children]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const key = e.key;
    if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Home" && key !== "End") {
      return;
    }
    const rows = getRowButtons(innerRef.current);
    if (rows.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    const currentIdx = active ? rows.indexOf(active as HTMLButtonElement) : -1;
    let nextIdx = currentIdx;
    if (key === "ArrowDown") nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % rows.length;
    else if (key === "ArrowUp") nextIdx = currentIdx <= 0 ? rows.length - 1 : currentIdx - 1;
    else if (key === "Home") nextIdx = 0;
    else if (key === "End") nextIdx = rows.length - 1;
    e.preventDefault();
    e.stopPropagation();
    const target = rows[nextIdx];
    for (const r of rows) r.tabIndex = r === target ? 0 : -1;
    target.focus();
  };

  return (
    <SheetListGroupContext.Provider value={{ role }}>
      <div
        className={cn("overflow-hidden rounded-2xl border", className)}
        style={{
          borderColor: "var(--glass-sheet-row-border)",
          background: "var(--glass-sheet-row-bg)",
        }}
      >
        <div
          ref={innerRef}
          role={role}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          onKeyDown={onKeyDown}
          className="divide-y"
          style={{ borderColor: "var(--glass-sheet-row-divider)" }}
        >
          {children}
        </div>
      </div>
    </SheetListGroupContext.Provider>
  );
}
