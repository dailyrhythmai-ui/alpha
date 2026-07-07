/**
 * Onboarding theme – thin shim over the shared design system so existing
 * imports keep working. Edit `src/design-system/tokens.ts` to re-skin the app.
 */
import { BRAND, ACCENT, glassChip, chipIdle, chipSelected, brandGradient } from "@/design-system";

export const ONB_ACCENT = ACCENT;
export const onbIdle = chipIdle;
export const onbSelected = chipSelected;
export const onbIconBg = `bg-gradient-to-br from-[hsl(${BRAND.grad1})]/15 via-[hsl(${BRAND.grad2})]/15 to-[hsl(${BRAND.grad3})]/15`;
export const onbIconColor = `text-[hsl(${ACCENT})]`;
export const onbChipBase = glassChip;
export const onbCtaGradient = brandGradient;
