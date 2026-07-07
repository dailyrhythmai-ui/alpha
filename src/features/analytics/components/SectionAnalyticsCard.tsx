import { memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import { metaFor } from "../sectionMeta";
import { formatNumber, type SectionStats, type SectionTrendSummary } from "../curate.section";
import { TrendPulsePopover } from "./TrendPulsePopover";
import { prettyKey } from "../curate";

interface Props {
  sectionKey: string;
  trend: SectionTrendSummary;
  stats: SectionStats;
  relationships: AnalyticsResultRow[];
  frequencies: AnalyticsResultRow[];
  distributions: AnalyticsResultRow[];
  insights: AnalyticsInsight[];
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
}

function deltaChip(t: SectionTrendSummary) {
  if (t.current === null || t.previous === null) return null;
  const diff = t.current - t.previous;
  if (Math.abs(diff) < 0.05) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
        <Minus className="h-3 w-3" /> steady
      </span>
    );
  }
  const Icon = diff > 0 ? TrendingUp : TrendingDown;
  const tone =
    diff > 0
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : "bg-rose-500/10 text-rose-600 dark:text-rose-400";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${tone}`}
    >
      <Icon className="h-3 w-3" />
      {diff > 0 ? "+" : ""}
      {formatNumber(diff)} vs prev
    </span>
  );
}

export const SectionAnalyticsCard = memo(function SectionAnalyticsCard({
  sectionKey,
  trend,
  stats,
  relationships,
  frequencies,
  distributions,
  insights,
  isExpanded,
  onToggle,
  delay = 0,
}: Props) {
  const meta = metaFor(sectionKey);
  const Icon = meta.icon;
  const isEmpty = stats.sampleCount === 0 && trend.direction === "insufficient_data";
  const factSummary =
    stats.sampleCount > 0
      ? `${stats.sampleCount} signal${stats.sampleCount === 1 ? "" : "s"} in window${
          stats.classification ? ` · ${stats.classification.label}` : ""
        }`
      : `No ${meta.label.toLowerCase()} logged yet`;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35, delay }}
      className="rounded-2xl border border-border/30 bg-card/80 p-[18px] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 text-left focus:outline-none"
        aria-expanded={isExpanded}
      >
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">{meta.label}</h2>
            {isEmpty ? (
              <span className="rounded-full bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                No data yet
              </span>
            ) : (
              deltaChip(trend)
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">{meta.blurb}</p>
        </div>
        <motion.div animate={{ rotate: isExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 pt-4">
              <div className="grid grid-cols-3 gap-2">
                <StatTile label="Latest" value={formatNumber(stats.latest)} />
                <StatTile label="Average" value={formatNumber(stats.mean)} />
                <StatTile
                  label="Samples"
                  value={stats.sampleCount > 0 ? `${stats.sampleCount}` : ","}
                />
              </div>

              {stats.classification ? (
                <div className="flex items-center gap-2 rounded-xl border border-border/30 bg-muted/10 px-3 py-2">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  <span className="text-xs text-foreground">
                    Current state: <span className="font-medium">{stats.classification.label}</span>
                  </span>
                  <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                    {prettyKey(stats.classification.key)}
                  </span>
                </div>
              ) : null}

              {frequencies.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Top entries
                  </span>
                  {frequencies.map((f) => {
                    const counts = (f.value_json?.counts ?? []).slice(0, 5);
                    const max = Math.max(1, ...counts.map((c) => c.count));
                    return (
                      <div key={f.id} className="flex flex-col gap-1.5">
                        <span className="text-[11px] text-muted-foreground">
                          {prettyKey(f.analytics_key)}
                        </span>
                        <ul className="space-y-1.5">
                          {counts.map((c) => (
                            <li key={c.key} className="flex items-center gap-2">
                              <span className="w-24 shrink-0 truncate text-[11px] text-foreground">
                                {c.label ?? prettyKey(c.key)}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/40">
                                <div
                                  className="h-full rounded-full bg-primary/70"
                                  style={{ width: `${(c.count / max) * 100}%` }}
                                />
                              </div>
                              <span className="w-6 text-right text-[10px] tabular-nums text-muted-foreground">
                                {c.count}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}

              {distributions.length > 0 && (
                <details className="rounded-xl border border-border/30 bg-muted/10 px-3 py-2">
                  <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Distribution detail
                  </summary>
                  <div className="mt-2 flex flex-col gap-2">
                    {distributions.map((d) => (
                      <div key={d.id} className="text-[11px] text-muted-foreground">
                        <p className="mb-1 text-foreground/80">{prettyKey(d.analytics_key)}</p>
                        <ul className="space-y-1">
                          {(d.value_json?.buckets ?? []).map((b, i) => (
                            <li key={i} className="flex justify-between tabular-nums">
                              <span>{b.label ?? `${b.min ?? "?"}–${b.max ?? "?"}`}</span>
                              <span>{b.count}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <TrendPulsePopover trend={trend} relationships={relationships} insights={insights} label={meta.label}>
                <p className="text-[11px] text-muted-foreground">{factSummary}</p>
              </TrendPulsePopover>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
});

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border/20 bg-muted/10 p-2.5">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-base font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}
