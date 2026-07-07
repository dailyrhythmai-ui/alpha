/**
 * Re-export shim. The canonical implementation lives in
 * `src/components/inputs/PhoneInput.tsx`. Kept here so existing
 * `./PhoneInput` relative imports inside `src/modules/settings/` keep
 * working without churn.
 */
export { PhoneInput } from "@/components/inputs/PhoneInput";
