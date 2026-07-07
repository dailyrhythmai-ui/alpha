import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { brandGradient, brandGradientGlass } from "./tokens";

type Variant = "primary" | "secondary" | "ghost" | "glass";
type Size = "sm" | "md" | "lg";

interface AppButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const sizeClass: Record<Size, string> = {
  sm: "h-9 px-4 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-sm",
};

// NOTE: Tailwind v4 only generates utilities for LITERAL class strings it can
// see in source files. Building these via template literals from `tokens.ts`
// constants made the gradient/border/shadow disappear silently — the Save
// button looked invisible. Keep these strings literal. If you change the brand
// HSL values in `tokens.ts`, update the literals here to match.
const variantClass: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-[hsl(220,80%,35%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)] text-white shadow-sm",
  secondary: "border border-border bg-background text-foreground",
  ghost: "bg-transparent text-foreground hover:bg-muted/40",
  glass:
    "bg-gradient-to-r from-[hsl(220,80%,35%)]/72 via-[hsl(200,80%,55%)]/68 to-[hsl(145,72%,42%)]/72 text-white border border-white/30 backdrop-blur-xl shadow-[0_10px_28px_-12px_hsl(200,80%,55%/0.62)] hover:from-[hsl(220,80%,35%)]/82 hover:via-[hsl(200,80%,55%)]/78 hover:to-[hsl(145,72%,42%)]/82",
};

/**
 * One button to rule them all — locks size, radius, font and colours
 * across the app. Edit `tokens.ts` / this file to re-skin every CTA.
 */
export const AppButton = forwardRef<HTMLButtonElement, AppButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold transition active:scale-[0.98] touch-manipulation disabled:pointer-events-none disabled:opacity-50",
        sizeClass[size],
        variantClass[variant],
        className,
      )}
      {...props}
    />
  ),
);
AppButton.displayName = "AppButton";
