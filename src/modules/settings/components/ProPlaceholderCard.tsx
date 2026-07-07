import { GradientShell, ProChip } from "@/features/home/components/PromoCard";
import type { PlaceholderRow } from "@/modules/settings/proPlaceholders";

type Accent = "blue" | "teal" | "orange" | "gold";

function pickAccent(key: string): Accent {
  if (key.startsWith("wake")) return "orange";
  if (key.startsWith("wind_down")) return "blue";
  return "teal";
}

/**
 * Pro teaser card used inside the Profile accordions for features that
 * aren't shipped yet. Visually mirrors `PromoCard` on Home so Pro feels
 * consistent across the app. Non-interactive on purpose.
 */
export function ProPlaceholderCard({ row }: { row: PlaceholderRow }) {
  const accent = row.accent ?? pickAccent(row.key);
  const groups = row.groups ?? (row.options ? [{ title: "", options: row.options }] : []);
  return (
    <div aria-disabled="true" className="cursor-default">
      <GradientShell accent={accent} className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            {row.icon ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
                {row.icon}
              </span>
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{row.label}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                {row.description ?? "Coming soon"}
              </p>
            </div>
          </div>
          <ProChip />
        </div>
        <div className="mt-3 flex flex-col gap-2.5">
          {groups.map((group, idx) => (
            <div key={group.title || idx} className="flex flex-col gap-1.5">
              {group.title ? (
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/55">
                  {group.title}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((opt) => (
                  <span
                    key={opt.value}
                    className="rounded-full border border-white/10 bg-white/10 px-2 py-1 text-[10px] font-medium text-white/85 backdrop-blur-sm"
                  >
                    {opt.label}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </GradientShell>
    </div>
  );
}
