import type { ResultGroup } from "../types";

const directionGlyph: Record<string, string> = {
  up: "↑",
  down: "↓",
  flat: "→",
};

export function ResultGroupCard({ group }: { group: ResultGroup }) {
  return (
    <article className="rounded-2xl border border-border/40 bg-card/60 p-5 backdrop-blur-xl">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {group.result_type.replace(/_/g, " ")}
      </h3>
      <ul className="mt-3 space-y-3">
        {group.rows.slice(0, 6).map((row) => {
          const value =
            row.value_text ??
            (row.value_numeric !== null
              ? row.value_numeric.toString()
              : (row.classification_label ?? ","));
          const dir = row.direction ? (directionGlyph[row.direction] ?? "") : "";
          return (
            <li key={row.id} className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {row.result_label ?? row.analytics_key}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {row.window_type.replace(/_/g, " ")}
                  {row.day_part ? ` · ${row.day_part}` : ""}
                  {row.sample_count ? ` · n=${row.sample_count}` : ""}
                </p>
              </div>
              <p className="text-sm font-semibold text-foreground">
                {dir} {value}
              </p>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
