import {
  Sun,
  Briefcase,
  Heart,
  HeartPulse,
  Moon,
  BedDouble,
  NotebookPen,
  Smile,
  Droplets,
  UtensilsCrossed,
  Activity,
  Sparkles,
  Brain,
  type LucideIcon,
} from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "./types";

export type SectionMeta = {
  key: string;
  label: string;
  blurb: string;
  icon: LucideIcon;
  order: number;
};

const META: Record<string, Omit<SectionMeta, "key">> = {
  wake_up: {
    label: "Wake",
    blurb: "How closely your mornings matched your plan",
    icon: Sun,
    order: 10,
  },
  wake: {
    label: "Wake",
    blurb: "How closely your mornings matched your plan",
    icon: Sun,
    order: 10,
  },
  work: {
    label: "Work",
    blurb: "Focus, output and how your work blocks felt",
    icon: Briefcase,
    order: 20,
  },
  wellness_score: {
    label: "Wellness Score",
    blurb: "Your composite daily score and how it's trending",
    icon: HeartPulse,
    order: 29,
  },
  wellness: {
    label: "Wellness",
    blurb: "Mood, hydration, food and movement together",
    icon: Heart,
    order: 30,
  },
  mood: { label: "Mood", blurb: "How you've been feeling day to day", icon: Smile, order: 32 },
  hydration: { label: "Hydration", blurb: "Your fluid intake patterns", icon: Droplets, order: 34 },
  nutrition: {
    label: "Nutrition",
    blurb: "What you ate and how it sat with you",
    icon: UtensilsCrossed,
    order: 36,
  },
  activity: {
    label: "Activity",
    blurb: "Movement, exercise and energy",
    icon: Activity,
    order: 38,
  },
  wind_down: {
    label: "Wind Down",
    blurb: "Evening rituals and how you transitioned to rest",
    icon: Moon,
    order: 40,
  },
  meditation: {
    label: "Meditation",
    blurb: "Time on the cushion and how it shifted your mood",
    icon: Brain,
    order: 45,
  },
  sleep: {
    label: "Sleep",
    blurb: "Duration, quality and your sleep window",
    icon: BedDouble,
    order: 50,
  },
  reflection: {
    label: "Reflection",
    blurb: "What you noticed and learned about yourself",
    icon: NotebookPen,
    order: 60,
  },
};

function titleCase(raw: string): string {
  return raw
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function deriveSectionKey(
  row: Pick<AnalyticsResultRow, "canonical_key" | "analytics_key">,
): string {
  const src = row.canonical_key ?? row.analytics_key ?? "";
  const head = src.split(".")[0]?.toLowerCase() ?? "";
  if (!head) return "other";
  // Normalise common aliases.
  if (head === "wake") return "wake_up";
  if (head === "winddown" || head === "wind-down") return "wind_down";
  return head;
}

export function metaFor(sectionKey: string): SectionMeta {
  const known = META[sectionKey];
  if (known) return { key: sectionKey, ...known };
  return {
    key: sectionKey,
    label: sectionKey === "other" ? "Other" : titleCase(sectionKey),
    blurb: "Patterns we've spotted in this area",
    icon: Sparkles,
    order: 900,
  };
}

export function listSections(rows: AnalyticsResultRow[]): SectionMeta[] {
  const keys = new Set<string>();
  for (const r of rows) keys.add(deriveSectionKey(r));
  return Array.from(keys)
    .map(metaFor)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/**
 * Canonical order for the rhythm sections across the entire app:
 * Wake → Work → Wellness → Wind Down → Sleep → Reflection.
 * Single source of truth — UI ordering, runtime checks and tests
 * all read from here.
 */
export const CANONICAL_SECTION_KEYS = [
  "wake_up",
  "work",
  "wellness",
  "wind_down",
  "meditation",
  "sleep",
  "reflection",
] as const;
export type CanonicalSectionKey = (typeof CANONICAL_SECTION_KEYS)[number];

/** Back-compat alias for older imports. */
export const DEFAULT_SECTION_KEYS = CANONICAL_SECTION_KEYS;

/**
 * Map DB `metadata.section` strings (as stored on question_definitions)
 * to the canonical UI key. Used by the runtime order check.
 */
export const DB_SECTION_TO_CANONICAL: Record<string, CanonicalSectionKey> = {
  "Wake Up": "wake_up",
  "Wake up": "wake_up",
  Wake: "wake_up",
  Work: "work",
  Wellness: "wellness",
  "Wind Down": "wind_down",
  "Wind down": "wind_down",
  Sleep: "sleep",
  Reflection: "reflection",
};

export function listSectionsWithDefaults(rows: AnalyticsResultRow[]): SectionMeta[] {
  const keys = new Set<string>(DEFAULT_SECTION_KEYS);
  for (const r of rows) keys.add(deriveSectionKey(r));
  return Array.from(keys)
    .map(metaFor)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** Anchor sections always rendered (day's bookends), even when empty. */
export const ANCHOR_SECTION_KEYS = new Set<string>([
  "wake_up",
  "wellness_score",
  "wind_down",
  "meditation",
  "sleep",
]);

/** Does a section actually have any analytics_results rows? */
export function sectionHasData(rows: AnalyticsResultRow[], sectionKey: string): boolean {
  for (const r of rows) {
    if (deriveSectionKey(r) === sectionKey) return true;
  }
  return false;
}

/**
 * Sections to render on the Analytics page: anchors + any section with data.
 * Empty defaults are hidden so cards aren't blank shells.
 */
export function listRenderableSections(rows: AnalyticsResultRow[]): SectionMeta[] {
  const keys = new Set<string>(ANCHOR_SECTION_KEYS);
  for (const r of rows) keys.add(deriveSectionKey(r));
  // Engagement is surfaced inside the Weekly rhythm card, not as its own section.
  keys.delete("engagement");
  return Array.from(keys)
    .map(metaFor)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** Heuristic insight→section match: looks at insight_type and title/summary text. */
export function insightMatchesSection(insight: AnalyticsInsight, sectionKey: string): boolean {
  // Primary: trust `metadata.analytics_key` head (set by the deterministic
  // pipeline). This is exact and avoids substring mismatches like
  // "work.arrived_on_time" failing because its body never says "work".
  const meta = (insight.metadata ?? {}) as Record<string, unknown>;
  const akey = typeof meta.analytics_key === "string" ? meta.analytics_key : null;
  if (akey) {
    const head = akey.split(".")[0]?.toLowerCase() ?? "";
    const normalised = head === "wake" ? "wake_up" : head === "winddown" ? "wind_down" : head;
    return normalised === sectionKey;
  }
  // Fallback for LLM/ai_* insights without an analytics_key: substring match
  // against title/summary/type.
  const metaInfo = metaFor(sectionKey);
  const needles = [sectionKey, sectionKey.replace(/_/g, " "), metaInfo.label.toLowerCase()];
  const hay =
    `${insight.insight_type ?? ""} ${insight.title ?? ""} ${insight.summary ?? ""}`.toLowerCase();
  return needles.some((n) => n && hay.includes(n));
}
