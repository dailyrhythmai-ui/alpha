import { type ReactNode, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { insightForSectionTrend } from "../insightLinks";
import { ExplainPanel } from "./ExplainPanel";

interface Props {
  trend: SectionTrendSummary;
  relationships: AnalyticsResultRow[];
  label: string;
  children: ReactNode;
  /**
   * Optional written explanations for this section. When supplied, the panel
   * surfaces the matching `analytics_insights` row (deterministic or LLM) for
   * the trend's source result. Without it, the panel still renders provenance.
   */
  insights?: AnalyticsInsight[];
  /**
   * Optional evidence node rendered inside the expanded body, above the
   * ExplainPanel. Use this for window-average / quant context that belongs
   * with the trend story rather than on the collapsed trigger row.
   */
  evidence?: ReactNode;
  /**
   * Honest empty-state sentence shown in the popover when there's no insight,
   * no trend source and no quant lead. Keeps the chevron consistent across
   * cards so a thin section reads as "no signal yet" instead of "broken".
   */
  emptyState?: string | null;
}

export function TrendPulsePopover({ trend, relationships, label, children, insights, evidence, emptyState }: Props) {
  const [open, setOpen] = useState(false);
  const hasTrend =
    trend.direction !== "insufficient_data" && (trend.current !== null || trend.previous !== null);

  const matchedInsight = useMemo(
    () => insightForSectionTrend(trend.source, insights),
    [insights, trend.source],
  );

  const relatedRows = useMemo(
    () => (trend.source ? [trend.source, ...relationships] : relationships),
    [trend.source, relationships],
  );

  // Option A: always render the chevron. ExplainPanel falls back to the
  // honest empty-state sentence when there's no insight + no trend source +
  // no quant lead, so every card stays visually consistent.

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex w-full items-center gap-2 text-left focus:outline-none"
        aria-label={`${open ? "Hide" : "Show"} ${label} trend details`}
      >
        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
          {!open && (
            <motion.span
              className="absolute inset-0 rounded-full border border-primary/40"
              animate={{ scale: [1, 1.8], opacity: [0.6, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeOut", repeatDelay: 1 }}
            />
          )}
          <span
            className={`absolute inset-0 rounded-full blur-md transition-opacity duration-500 ${
              hasTrend
                ? "bg-primary/30 opacity-60 group-hover:opacity-90"
                : "bg-primary/15 opacity-40 group-hover:opacity-60"
            }`}
          />
          <motion.span
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="relative h-3.5 w-3.5 rounded-full bg-gradient-to-br from-[hsl(220,80%,45%)] via-[hsl(30,90%,55%)] to-[hsl(25,95%,50%)] shadow-md"
          />
        </span>
        <div className="min-w-0 flex-1">{children}</div>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="mt-2.5">
              <ExplainPanel
                insight={matchedInsight}
                result={trend.source}
                results={relatedRows}
                label={`${label} trend`}
                lead={evidence}
                emptyState={emptyState ?? undefined}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
