import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";
import type { QuestionPlanItem } from "@/features/onboarding/types";

/**
 * Props every registered progress card receives. The route only forwards
 * the section a card was matched into so the card itself stays decoupled
 * from the route's loading / answers state.
 */
export interface ProgressCardProps {
  /** The Progress section name this card was matched into (e.g. "Wake Up"). */
  section: string;
  /** The current log_date the page is viewing (YYYY-MM-DD). */
  logDate: string;
  /** Whether the viewed date is today. */
  isToday: boolean;
}

/**
 * One pillar-agent card on the progress page. Registered side-effect from
 * `src/features/<agent>/register.ts`.
 *
 * `ownsQuestion` is the contract that lets the route hide the raw Q&A items
 * the rich card already owns. Today this replaces the hardcoded
 * `metadata.context === "habit"` filter that used to live in the route.
 */
export interface ProgressCardEntry {
  /** Stable id used as React key + telemetry. */
  id: string;
  /** Pillar agent that owns this card. */
  agentKey: string;
  /** Sort order within the matched section. */
  order: number;
  /** Optional gating tier. */
  requiredTier?: TierId;
  /**
   * Predicate that returns `true` for any question this card owns. The
   * route hides matching questions from the generic Q&A panel and
   * renders the card instead.
   */
  ownsQuestion: (q: QuestionPlanItem) => boolean;
  /** Render function. */
  Render: ComponentType<ProgressCardProps>;
}

const registry = new Map<string, ProgressCardEntry>();

/** Register or replace a card. Safe to call multiple times (HMR). */
export function registerProgressCard(entry: ProgressCardEntry): void {
  registry.set(entry.id, entry);
}

/** Remove a card by id (rare; mostly for tests). */
export function unregisterProgressCard(id: string): void {
  registry.delete(id);
}

/** All registered progress cards, sorted by `order` then `id`. */
export function getProgressCards(): ProgressCardEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}

/**
 * Returns the registered cards whose `ownsQuestion` matches any question
 * in the given section. The route uses this to decide which rich cards to
 * render below each section's Q&A panel.
 */
export function progressCardsForSection(questions: QuestionPlanItem[]): ProgressCardEntry[] {
  return getProgressCards().filter((c) => questions.some((q) => c.ownsQuestion(q)));
}

/**
 * Returns the union of question predicates as a single function. The route
 * uses this to filter the generic Q&A panel — any question owned by a
 * registered card is hidden from the panel because the card renders it.
 */
export function isQuestionOwnedByCard(q: QuestionPlanItem): boolean {
  for (const c of registry.values()) {
    if (c.ownsQuestion(q)) return true;
  }
  return false;
}
