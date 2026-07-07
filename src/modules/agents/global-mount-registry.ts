import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";

/**
 * A "global mount" is a piece of UI that an agent renders outside of any
 * card slot — e.g. Aria's floating FAB, the onboarding gate, an "open
 * Archie" entry button. They mount once at the app shell level via
 * `<GlobalMounts />` and are sorted by `order`.
 *
 * This is the spine-style surface equivalent of `HomeCardEntry`. Both
 * spine and pillar agents may register one; the distinction does not
 * exist in code.
 */
export interface GlobalMountEntry {
  /** Stable id used as React key + telemetry. */
  id: string;
  /** Agent that owns this mount. Hidden when this key is not enabled. */
  agentKey: string;
  /** Render order; lower mounts first. */
  order: number;
  /** Optional gating tier. */
  requiredTier?: TierId;
  /** Render function — receives no props; mounts read context themselves. */
  Render: ComponentType<Record<string, never>>;
}

const registry = new Map<string, GlobalMountEntry>();

/** Register or replace a global mount. Safe to call multiple times (HMR). */
export function registerGlobalMount(entry: GlobalMountEntry): void {
  registry.set(entry.id, entry);
}

/** Remove by id (mostly for tests). */
export function unregisterGlobalMount(id: string): void {
  registry.delete(id);
}

/** All registered global mounts, sorted by `order` then `id`. */
export function getGlobalMounts(): GlobalMountEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}