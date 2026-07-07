/**
 * Design tokens for the Daily Rhythm app.
 *
 * SINGLE SOURCE OF TRUTH for colours, gradient stops, accents and chrome
 * sizes used across onboarding, home, profile, notifications and settings.
 *
 * To re-skin the whole app (e.g. when the future Org Admin "branding" tab
 * lets an organisation pick its own colours), change the values here and
 * everything that imports from `@/design-system` follows.
 */

// HSL components (without the `hsl()` wrapper so they can be composed
// inline in Tailwind arbitrary values, e.g. `bg-[hsl(var(--brand-1))]`).
export const BRAND = {
  /** Deep brand blue — gradient start */
  grad1: "220,80%,35%",
  /** Mid brand blue — gradient middle (also the accent hue) */
  grad2: "200,80%,55%",
  /** Brand green — gradient end */
  grad3: "145,72%,42%",
} as const;

/** Primary accent used for selection states, focus rings, highlights. */
export const ACCENT = BRAND.grad2;

/** Standard chip / button height used everywhere. */
export const CHIP_HEIGHT = "h-10";

/** Standard radius for cards, sheets and inputs. */
export const RADIUS = "rounded-2xl";

/** Brand gradient (used for primary CTAs and the orb). */
export const brandGradient = `bg-gradient-to-r from-[hsl(${BRAND.grad1})] via-[hsl(${BRAND.grad2})] to-[hsl(${BRAND.grad3})]`;

/** Translucent glass version of the brand gradient — for sheet Save CTAs. */
export const brandGradientGlass = `bg-gradient-to-r from-[hsl(${BRAND.grad1})]/72 via-[hsl(${BRAND.grad2})]/68 to-[hsl(${BRAND.grad3})]/72 text-white border border-white/30 backdrop-blur-xl shadow-[0_10px_28px_-12px_hsl(${BRAND.grad2}/0.62)] hover:from-[hsl(${BRAND.grad1})]/82 hover:via-[hsl(${BRAND.grad2})]/78 hover:to-[hsl(${BRAND.grad3})]/82`;
