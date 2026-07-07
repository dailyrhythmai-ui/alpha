import { BRAND, ACCENT, CHIP_HEIGHT, RADIUS } from "./tokens";

/**
 * Glass surface tokens. Edit one of these strings and every card,
 * sheet, input and chip across the app updates.
 */

/** Cards, drawers, sheets — main containers. */
export const glassSurface = `${RADIUS} border border-border/40 bg-background/70 backdrop-blur-xl`;

/** Inputs, time-wheel container, dropdowns. */
export const glassInput = `${RADIUS} border border-border/30 bg-background/80 backdrop-blur-xl`;

/** Base for chip / pill buttons (matches the onboarding chip style). */
export const glassChip = `${RADIUS} px-4 ${CHIP_HEIGHT} flex items-center justify-center text-xs font-medium transition-all backdrop-blur-xl`;

/** Idle (unselected) chip background. */
export const chipIdle = `bg-gradient-to-br from-[hsl(${BRAND.grad1})]/10 via-[hsl(${BRAND.grad2})]/10 to-[hsl(${BRAND.grad3})]/10 text-foreground/70 hover:from-[hsl(${BRAND.grad1})]/15 hover:via-[hsl(${BRAND.grad2})]/15 hover:to-[hsl(${BRAND.grad3})]/15`;

/** Selected chip background. */
export const chipSelected = `bg-[hsl(${ACCENT})]/20 text-[hsl(${ACCENT})] ring-1 ring-[hsl(${ACCENT})]/40`;
