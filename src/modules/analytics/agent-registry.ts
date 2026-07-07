import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";
import type { AnalyticsBundle } from "@/server/features/analytics/analytics.functions";

/**
 * Props every analytics card receives. Cards pull their slice from the
 * bundle themselves (via `sectionInsights/Trend/Relationships`) so adding a
 * new agent never requires editing the page-level section component.
 */
export interface AnalyticsCardProps {
  bundle: AnalyticsBundle | null;
  rangeDays: number;
  expandedSection: string | null;
  toggleSection: (section: string) => void;
}

/**
 * One pillar card on the analytics page. Owned by an agent (or built-in for
 * the few pillars that don't yet have a dedicated agent — work / sleep).
 */
export interface AnalyticsCardEntry {
  /** Stable id used as React key + telemetry. */
  id: string;
  /** Agent that owns this card, or null for built-ins (work, sleep). */
  agentKey: string | null;
  /** Canonical section key from `CANONICAL_SECTION_KEYS`. */
  sectionKey: string;
  /** Sort order on the page. Lower = higher up. */
  order: number;
  /** Optional gating tier; matches the same tiers used for sections. */
  requiredTier?: TierId;
  /** Whether the card should render for the current bundle (defaults to always true). */
  enabled?: (bundle: AnalyticsBundle | null) => boolean;
  /** Render function. Card pulls its data slice from the bundle. */
  Render: ComponentType<AnalyticsCardProps>;
}

const registry = new Map<string, AnalyticsCardEntry>();

/** Register or replace a card. Safe to call multiple times (HMR). */
export function registerAnalyticsCard(entry: AnalyticsCardEntry): void {
  registry.set(entry.id, entry);
}

/** Remove a card by id (rare; mostly for tests). */
export function unregisterAnalyticsCard(id: string): void {
  registry.delete(id);
}

/** All registered cards, sorted by `order` then `id`. */
export function getAnalyticsCards(): AnalyticsCardEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}