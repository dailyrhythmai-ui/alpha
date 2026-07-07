/**
 * Phone — single source of truth for the phone-number rule used everywhere
 * in the app: <PhoneInput> on the client, sanitizePhone on the server, and
 * any precheck guard before a server call.
 *
 * Canonical shape: `+<country><digits>` (no spaces / dashes / parens),
 * 10–15 digits total, max 20 chars. UK/US/IE/AU/IN supported.
 *
 * SSR-safe: pure functions, no React, no Intl, no DOM.
 */

export interface CountryCode {
  code: string;
  label: string;
}

/** Supported country codes for the picker. Extend here, propagates everywhere. */
export const COUNTRY_CODES: ReadonlyArray<CountryCode> = [
  { code: "+44", label: "UK" },
  { code: "+1", label: "US" },
  { code: "+353", label: "IE" },
  { code: "+61", label: "AU" },
  { code: "+91", label: "IN" },
];

export const DEFAULT_COUNTRY_CODE = "+44";

/** Strip whitespace, parens, dashes — leaves digits and a leading +. */
function compact(value: string | null | undefined): string {
  return (value ?? "").replace(/[\s().-]/g, "");
}

/**
 * Split a stored phone string into its picker parts. Falls back to the
 * default country and treats anything without `+<known-code>` as raw local
 * digits, so partially-typed values still render sensibly.
 */
export function splitPhone(value: string | null | undefined): { code: string; local: string } {
  const cleaned = compact(value);
  const match = COUNTRY_CODES.find((entry) => cleaned.startsWith(entry.code));
  const code = match?.code ?? DEFAULT_COUNTRY_CODE;
  const local = cleaned.startsWith(code) ? cleaned.slice(code.length) : cleaned.replace(/^\+/, "");
  return { code, local };
}

/** Build a canonical `+<country><digits>` from picker parts (strips leading 0s). */
export function joinPhone(code: string, local: string): string | null {
  const digits = local.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `${code}${digits}` : null;
}

/** True when the value matches the canonical shape. Empty / null is NOT valid. */
export function isValidInternationalPhone(value: string | null | undefined): boolean {
  const c = compact(value);
  if (!c.startsWith("+")) return false;
  if (c.length > 20) return false;
  const digits = c.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Normalise to the canonical shape or return null. Throws on a non-empty
 * value that cannot be coerced — so callers (the server, toggle guards) can
 * surface a meaningful error instead of writing garbage to the database.
 *
 * Empty / null / whitespace → null (clearing the field is always allowed).
 * Bare digits or a leading `0` (UK national) are coerced to `+44…` using
 * `DEFAULT_COUNTRY_CODE` so legacy inputs never reach the database.
 */
export function normalizePhone(value: string | null | undefined): string | null {
  const c = compact(value);
  if (!c) return null;
  let candidate = c;
  if (!candidate.startsWith("+")) {
    if (candidate.startsWith("0")) {
      candidate = `${DEFAULT_COUNTRY_CODE}${candidate.replace(/^0+/, "")}`;
    } else if (/^\d+$/.test(candidate)) {
      candidate = `${DEFAULT_COUNTRY_CODE}${candidate}`;
    }
  }
  if (!isValidInternationalPhone(candidate)) {
    throw new Error("Enter a phone number in international format, for example +447700900000.");
  }
  return candidate;
}
