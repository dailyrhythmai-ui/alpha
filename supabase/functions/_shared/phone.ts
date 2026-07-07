// Deno mirror of `src/lib/phone.ts` `normalizePhone`. Single rule for the
// canonical `+<country><digits>` shape applied at every write/read site.
// Defaults bare / leading-0 inputs to UK (+44) so legacy values still
// dispatch through Twilio + ElevenLabs.

const DEFAULT_COUNTRY_CODE = "+44";

function compact(value: string | null | undefined): string {
  return (value ?? "").replace(/[\s().-]/g, "");
}

function valid(v: string): boolean {
  if (!v.startsWith("+")) return false;
  if (v.length > 20) return false;
  const digits = v.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Normalise a phone string to `+<country><digits>` or `null`.
 * Throws if the value is non-empty but unparseable.
 */
export function sanitizePhone(value: string | null | undefined): string | null {
  const c = compact(value);
  if (!c) return null;

  let candidate = c;
  if (candidate.startsWith("+")) {
    // already international — validate as-is
  } else if (candidate.startsWith("0")) {
    candidate = `${DEFAULT_COUNTRY_CODE}${candidate.replace(/^0+/, "")}`;
  } else if (/^\d+$/.test(candidate)) {
    candidate = `${DEFAULT_COUNTRY_CODE}${candidate}`;
  }

  if (!valid(candidate)) {
    throw new Error(
      "Enter a phone number in international format, for example +447700900000.",
    );
  }
  return candidate;
}