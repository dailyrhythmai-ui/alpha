import type { TimingDay } from "../timing";

const STATUS_CFG: Record<TimingDay["status"], { cls: string; ring: string }> = {
  on_time: { cls: "bg-success", ring: "ring-success/30" },
  early: { cls: "bg-amber-400", ring: "ring-amber-400/20" },
  late: { cls: "bg-destructive/70", ring: "ring-destructive/20" },
  no_data: { cls: "bg-muted/35", ring: "ring-muted/10" },
};

export function TimingDriftStrip({ days }: { days: TimingDay[] }) {
  return (
    <div className="flex items-center justify-between">
      {days.map((d) => (
        <div key={d.iso} className="flex flex-col items-center gap-1.5">
          <span className="text-[9px] text-muted-foreground">{d.day}</span>
          <div
            className={`h-3.5 w-3.5 rounded-full ring-2 ${STATUS_CFG[d.status].cls} ${STATUS_CFG[d.status].ring}`}
            title={
              d.deltaMin === null ? "No data" : `${d.deltaMin > 0 ? "+" : ""}${d.deltaMin} min`
            }
          />
        </div>
      ))}
    </div>
  );
}

export function TimingDriftLegend() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
      {(
        [
          ["on_time", "On time"],
          ["early", "Early"],
          ["late", "Late"],
          ["no_data", "No data"],
        ] as Array<[TimingDay["status"], string]>
      ).map(([k, label]) => (
        <div key={k} className="flex items-center gap-1">
          <div className={`h-1.5 w-1.5 rounded-full ${STATUS_CFG[k].cls}`} />
          <span className="text-[9px] text-muted-foreground">{label}</span>
        </div>
      ))}
    </div>
  );
}
