import type { ComponentType } from "react";
import type { TierId } from "@/config/tiers";

/**
 * A "settings panel" is a section an agent contributes to `/settings` —
 * e.g. Feedback's "Send feedback" entry, Support's routine config card,
 * an agent's preferences sheet. The settings route renders
 * `<SettingsPanels />` which iterates registered entries in order.
 */
export interface SettingsPanelEntry {
  /** Stable id used as React key + telemetry. */
  id: string;
  /** Agent that owns this panel. Hidden when this key is not enabled. */
  agentKey: string;
  /** Render order within /settings; lower first. */
  order: number;
  /** Optional gating tier. */
  requiredTier?: TierId;
  /** Render function. */
  Render: ComponentType<Record<string, never>>;
}

const registry = new Map<string, SettingsPanelEntry>();

/** Register or replace a settings panel. Safe to call multiple times. */
export function registerSettingsPanel(entry: SettingsPanelEntry): void {
  registry.set(entry.id, entry);
}

export function unregisterSettingsPanel(id: string): void {
  registry.delete(id);
}

/** All registered settings panels, sorted by `order` then `id`. */
export function getSettingsPanels(): SettingsPanelEntry[] {
  return Array.from(registry.values()).sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
}