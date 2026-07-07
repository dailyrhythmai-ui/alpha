import { cn } from "@/lib/utils";

type Accent = "blue" | "teal" | "orange" | "indigo" | "purple" | "peach" | "gold" | "lavender";

const GRADIENTS: Record<Accent, string> = {
  blue: "from-agent-blue-deep via-agent-blue-mid to-[hsl(180,70%,45%)]",
  teal: "from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]",
  orange: "from-agent-blue-deep via-agent-blue-mid to-[hsl(25,95%,55%)]",
  indigo: "from-agent-blue-deep via-agent-blue-mid to-[hsl(255,70%,55%)]",
  purple: "from-agent-blue-deep via-agent-blue-mid to-[hsl(250,75%,65%)]",
  peach: "from-agent-blue-deep via-agent-blue-mid to-[hsl(20,90%,65%)]",
  gold: "from-agent-blue-deep via-agent-blue-mid to-[hsl(45,90%,55%)]",
  lavender: "from-agent-blue-deep via-agent-blue-mid to-[hsl(270,65%,72%)]",
};

export function ProChip({ label = "pro" }: { label?: string } = {}) {
  return (
    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white/90 backdrop-blur-sm">
      {label}
    </span>
  );
}

export function GradientShell({
  children,
  accent = "blue",
  onClick,
  className,
}: {
  children: React.ReactNode;
  accent?: Accent;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-gradient-to-br",
        GRADIENTS[accent],
        onClick && "cursor-pointer transition-transform active:scale-[0.99]",
      )}
      onClick={onClick}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl bg-background/10 backdrop-blur-xl",
          className,
        )}
      >
        <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-baby-blue/10 blur-2xl" />
        <div className="absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-teal/10 blur-2xl" />
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}

interface PromoCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  bullets?: string[];
  accent?: Accent;
  onClick?: () => void;
}

export function PromoCard({
  title,
  subtitle,
  icon,
  bullets,
  accent = "blue",
  onClick,
}: PromoCardProps) {
  return (
    <GradientShell accent={accent} onClick={onClick} className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{title}</p>
            {subtitle ? (
              <p className="mt-0.5 text-[11px] leading-snug text-white/70">{subtitle}</p>
            ) : null}
          </div>
        </div>
        <ProChip />
      </div>
      {bullets && bullets.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {bullets.map((b) => (
            <span
              key={b}
              className="rounded-full border border-white/10 bg-white/10 px-2 py-1 text-[10px] font-medium text-white/85 backdrop-blur-sm"
            >
              {b}
            </span>
          ))}
        </div>
      ) : null}
    </GradientShell>
  );
}

interface PromoTileProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: Accent;
  onClick?: () => void;
}

export function PromoTile({ title, subtitle, icon, accent = "blue", onClick }: PromoTileProps) {
  return (
    <GradientShell accent={accent} onClick={onClick} className="flex-1 p-3">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between">
          {icon ? (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              {icon}
            </span>
          ) : (
            <span />
          )}
          <ProChip />
        </div>
        <p className="mt-2 text-[12px] font-semibold leading-tight text-white">{title}</p>
        {subtitle ? (
          <p className="mt-0.5 text-[10px] leading-snug text-white/70">{subtitle}</p>
        ) : null}
      </div>
    </GradientShell>
  );
}
