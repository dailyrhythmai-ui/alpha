import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";
import type { HomeSectionContext } from "@/features/home/types";

/**
 * Slot a registered home card lands in. Mirrors the existing visual
 * sections on `/home` so cards stay grouped sensibly.
 */
export type HomeCardSlot = "morning" | "midday" | "evening" | "global";

/**
 * Props every registered home card receives. Cards may use the shared
 * `HomeSectionContext` to read rows / preferences / openers — same shape
 * the existing section components consume.
 */
export interface HomeCardProps {
  ctx: HomeSectionContext;
}

/**
 * One pillar-agent card on the home page. Registered side-effect from
 * `src/features/<agent>/register.ts` and rendered by the home route's
 * registry loop.
 */
export interface HomeCardEntry {
  /** Stable id used as React key + telemetry. */
  id: string;
  /** Pillar agent that owns this card. */
  agentKey: string;
  /** Which visual slot to render in. */
  slot: HomeCardSlot;
  /** Sort order within the slot. Lower = higher up. */
  order: number;
  /** Optional gating tier. */
  requiredTier?: TierId;
  /** Optional per-render gate (e.g. needs profile field set). */
  enabled?: (ctx: HomeSectionContext) => boolean;
  /** Render function. */
  Render: ComponentType<HomeCardProps>;
}

const registry = new Map<string, HomeCardEntry>();

/** Register or replace a card. Safe to call multiple times (HMR). */
export function registerHomeCard(entry: HomeCardEntry): void {
  registry.set(entry.id, entry);
}

/** Remove a card by id (rare; mostly for tests). */
export function unregisterHomeCard(id: string): void {
  registry.delete(id);
}

/** All registered cards in a slot, sorted by `order` then `id`. */
export function getHomeCards(slot: HomeCardSlot): HomeCardEntry[] {
  return Array.from(registry.values())
    .filter((c) => c.slot === slot)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** All registered cards (any slot), sorted. Mostly for tests / debug. */
export function getAllHomeCards(): HomeCardEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}
