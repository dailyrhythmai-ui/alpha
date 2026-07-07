import {
  CANONICAL_SECTION_KEYS,
  DB_SECTION_TO_CANONICAL,
  type CanonicalSectionKey,
} from "./sectionMeta";

export type SectionOrderItem = {
  order_index: number;
  section: string | null | undefined;
};

/**
 * Reduce a list of question items to the unique sequence of canonical
 * section keys based on first appearance after sorting by order_index.
 * Unknown / null sections are ignored.
 */
export function deriveBackendSectionOrder(items: SectionOrderItem[]): CanonicalSectionKey[] {
  const sorted = [...items].sort((a, b) => a.order_index - b.order_index);
  const seen = new Set<CanonicalSectionKey>();
  const out: CanonicalSectionKey[] = [];
  for (const it of sorted) {
    const dbName = (it.section ?? "").trim();
    const canonical = DB_SECTION_TO_CANONICAL[dbName];
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  return out;
}

export type SectionOrderCheck =
  | { ok: true; order: CanonicalSectionKey[] }
  | {
      ok: false;
      expected: CanonicalSectionKey[];
      actual: CanonicalSectionKey[];
      message: string;
    };

export function checkSectionOrder(items: SectionOrderItem[]): SectionOrderCheck {
  const actual = deriveBackendSectionOrder(items);
  const expected = [...CANONICAL_SECTION_KEYS] as CanonicalSectionKey[];
  const ok = actual.length === expected.length && actual.every((k, i) => k === expected[i]);
  if (ok) return { ok: true, order: actual };
  return {
    ok: false,
    expected,
    actual,
    message: `Backend section order ${JSON.stringify(actual)} does not match canonical ${JSON.stringify(expected)}`,
  };
}

let warned = false;

/**
 * Side-effecting helper: log once per session if backend order drifts
 * from canonical. Safe to call from a loader / effect on every fetch.
 */
export function warnIfSectionOrderDrift(items: SectionOrderItem[]): SectionOrderCheck {
  const result = checkSectionOrder(items);
  if (!result.ok && !warned) {
    warned = true;
    console.error("[analytics] " + result.message, {
      expected: result.expected,
      actual: result.actual,
    });
  }
  return result;
}
