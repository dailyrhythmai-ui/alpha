/**
 * Support agent — agent registration.
 *
 * Support's surfaces (SupportHomeCard, SupportProgressCard, routine config
 * in settings) currently mount via the shared section components and the
 * settings route. Registration here exists so Support appears in the
 * unified `registerAll.ts` inventory; when those mounts migrate to
 * `registerHomeCard` / `registerProgressCard` / `registerSettingsPanel`,
 * only this file and the section/route file change.
 *
 * Per core memory: Support has Home + Progress cards only — never an
 * analytics card.
 */
export function registerSupportAgent(): void {
  // Intentional no-op for now. See file header.
}