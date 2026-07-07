import type { CSSProperties, ReactNode } from "react";
import { Plus, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type WellbeingAccent = "indigo" | "blue" | "emerald" | "orange" | "slate";

/**
 * Shared visual shell for the four Wellbeing tiles (Body / Hydration /
 * Nutrition / Activity). Each tile gets a per-accent eyebrow, top-right
 * icon or progress ring chip, big value, optional inline progress bar
 * with completion checkmark, and a coloured tap-friendly action button.
 */
interface Props {
  label: string;
  value: ReactNode;
  subtitle?: ReactNode;
  muted?: boolean;
  /** 0–100 progress used for ring + bar + complete state. */
  progress?: number;
  actionLabel: string;
  onAction: () => void;
  busy?: boolean;
  onCardClick?: () => void;
  className?: string;
  /** Accent colour key. */
  accent: WellbeingAccent;
  /** Icon shown in the top-right chip (overridden by ring when showRing). */
  icon?: ReactNode;
  /** Render circular progress ring around the top-right icon. */
  showRing?: boolean;
  /** Hide the inline progress bar (e.g. for Body tile). */
  hideProgressBar?: boolean;
  /** Action button style: solid (filled accent) or soft (tinted). */
  actionVariant?: "solid" | "soft";
  /** Allow the subtitle to wrap to multiple lines instead of single-line truncate. */
  subtitleWrap?: boolean;
}

const ACCENT_VAR: Record<WellbeingAccent, string> = {
  indigo: "var(--wb-indigo)",
  blue: "var(--wb-blue)",
  emerald: "var(--wb-emerald)",
  orange: "var(--wb-orange)",
  slate: "var(--wb-slate)",
};

export function WellbeingActionCard({
  label,
  value,
  subtitle,
  muted,
  progress,
  actionLabel,
  onAction,
  busy,
  onCardClick,
  className,
  accent,
  icon,
  showRing,
  hideProgressBar,
  actionVariant = "solid",
  subtitleWrap,
}: Props) {
  const Wrapper: "button" | "div" = onCardClick && muted ? "button" : "div";
  const pct = Math.max(0, Math.min(100, progress ?? 0));
  const complete = !muted && pct >= 100;
  const accentColor = ACCENT_VAR[accent];
  const accentStyle = { "--wb-accent": accentColor } as CSSProperties;

  // ring math
  const r = 14;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);

  return (
    <Wrapper
      type={onCardClick && muted ? "button" : undefined}
      onClick={onCardClick && muted ? onCardClick : undefined}
      style={accentStyle}
      className={cn(
        "glass-card relative flex aspect-square w-full flex-col justify-between overflow-hidden p-4 text-left",
        muted && "border-dashed border-border/40",
        onCardClick && muted && "cursor-pointer transition-transform active:scale-[0.97]",
        className,
      )}
    >
      {/* soft accent glow */}
      {!muted ? (
        <div
          aria-hidden
          className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full blur-2xl"
          style={{ background: "color-mix(in srgb, var(--wb-accent) 22%, transparent)" }}
        />
      ) : null}

      <div className="relative flex items-start justify-between">
        <span
          className="text-[10px] font-bold uppercase tracking-wider"
          style={{ color: muted ? undefined : "var(--wb-accent)" }}
        >
          {label}
        </span>
        {showRing && !muted ? (
          <div className="relative flex h-8 w-8 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 32 32">
              <circle
                cx="16"
                cy="16"
                r={r}
                strokeWidth="3"
                fill="transparent"
                stroke="color-mix(in srgb, var(--wb-accent) 18%, transparent)"
              />
              <circle
                cx="16"
                cy="16"
                r={r}
                strokeWidth="3"
                fill="transparent"
                stroke="var(--wb-accent)"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 500ms ease" }}
              />
            </svg>
            <span
              className="absolute flex h-3 w-3 items-center justify-center"
              style={{ color: "var(--wb-accent)" }}
            >
              {icon}
            </span>
          </div>
        ) : icon ? (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl"
            style={{
              background: muted
                ? "color-mix(in srgb, var(--foreground) 6%, transparent)"
                : "color-mix(in srgb, var(--wb-accent) 12%, transparent)",
              color: muted ? "var(--muted-foreground)" : "var(--wb-accent)",
            }}
          >
            {icon}
          </span>
        ) : null}
      </div>

      <div className="relative mt-2">
        <p
          className={cn(
            "flex min-w-0 items-center gap-1.5 text-lg font-bold",
            muted ? "text-muted-foreground/60" : "text-foreground",
          )}
        >
          {muted ? <Plus className="h-3.5 w-3.5 shrink-0" /> : null}
          <span className="truncate">{muted ? "Tap to set up" : value}</span>
        </p>
        {subtitle ? (
          <p
            className={cn(
              "mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground/70",
              subtitleWrap ? "flex-wrap" : "truncate",
            )}
          >
            <span className={cn(subtitleWrap ? "whitespace-normal leading-snug" : "truncate")}>
              {subtitle}
            </span>
            {complete ? (
              <Check className="h-3 w-3 shrink-0" style={{ color: "var(--wb-accent)" }} />
            ) : null}
          </p>
        ) : null}
        {!muted && !hideProgressBar ? (
          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
            style={{ background: "color-mix(in srgb, var(--wb-accent) 14%, transparent)" }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${pct}%`, background: "var(--wb-accent)" }}
            />
          </div>
        ) : null}
      </div>

      {!muted ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAction();
          }}
          disabled={busy}
          className={cn(
            "relative mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-[12px] font-bold transition active:scale-[0.96] disabled:opacity-50",
          )}
          style={
            actionVariant === "solid"
              ? {
                  background: "var(--wb-accent)",
                  color: "white",
                  boxShadow: "0 8px 20px -8px color-mix(in srgb, var(--wb-accent) 60%, transparent)",
                }
              : {
                  background: "color-mix(in srgb, var(--wb-accent) 14%, transparent)",
                  color: "var(--wb-accent)",
                  border: "1px solid color-mix(in srgb, var(--wb-accent) 28%, transparent)",
                }
          }
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : actionVariant === "solid" ? (
            <Plus className="h-3.5 w-3.5" />
          ) : null}
          <span className="truncate">{actionLabel}</span>
        </button>
      ) : null}
    </Wrapper>
  );
}
