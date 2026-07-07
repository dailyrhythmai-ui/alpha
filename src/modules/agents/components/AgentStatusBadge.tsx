export type AgentDisplayStatus = "active" | "experimental" | "coming_soon" | "deprecated";

const statusConfig: Record<
  AgentDisplayStatus,
  { label: string; dotClass: string; pillClass: string }
> = {
  active: {
    label: "Active",
    dotClass: "bg-primary",
    pillClass: "bg-primary/10 text-primary",
  },
  experimental: {
    label: "Experimental",
    dotClass: "bg-accent-foreground/70",
    pillClass: "bg-accent text-accent-foreground",
  },
  coming_soon: {
    label: "Coming Soon",
    dotClass: "bg-muted-foreground/40",
    pillClass: "bg-muted text-muted-foreground",
  },
  deprecated: {
    label: "Deprecated",
    dotClass: "bg-destructive/60",
    pillClass: "bg-destructive/10 text-destructive/70",
  },
};

export function AgentStatusBadge({ status }: { status: AgentDisplayStatus }) {
  const cfg = statusConfig[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${cfg.pillClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}
