/**
 * Live "calories burnt today" — pure compute, no I/O.
 *
 * burnt_today = BMR × elapsed_day_fraction + sum(prg_activity_kcal_today)
 *
 * BMR is the resting metabolic rate already derived in `metrics.ts` from
 * the user's identity fields. The elapsed fraction uses the user's local
 * calendar day (`local-date` timezone resolution) so the number resets at
 * the user's midnight, not UTC.
 *
 * Net calories = eaten − burnt. Display only — does NOT feed the Wellness
 * Score formula (which lives in `metrics.ts`).
 */

/** Fraction of the user's local day that has elapsed [0, 1]. */
export function elapsedDayFraction(tz?: string | null, now: Date = new Date()): number {
  const zone = tz && isUsableZone(tz) ? tz : resolveBrowserZone();
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const h = parseInt(get("hour"), 10) || 0;
  const m = parseInt(get("minute"), 10) || 0;
  const s = parseInt(get("second"), 10) || 0;
  const seconds = h * 3600 + m * 60 + s;
  return Math.min(1, Math.max(0, seconds / 86400));
}

function isUsableZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function resolveBrowserZone(): string {
  if (typeof Intl === "undefined") return "UTC";
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return z && isUsableZone(z) ? z : "UTC";
  } catch {
    return "UTC";
  }
}

export interface BurntInputs {
  bmrKcal: number | null;
  activityKcalToday: number;
  /**
   * NHS-aligned daily energy expenditure (BMR × Physical Activity Level).
   * Used as the daily reference / goalpost so the denominator matches the
   * Nutrition card's target. Falls back to `bmr + activity` when null.
   */
  tdeeKcal?: number | null;
  /** User's IANA zone; falls back to browser. */
  timezone?: string | null;
  /** Override for tests. */
  now?: Date;
}

export interface BurntToday {
  /** Calories burnt so far today (BMR × elapsed + activity). Rounded. */
  burntKcal: number;
  /** Projected total burn for the full day (BMR + activity logged so far). Rounded. */
  projectedDayKcal: number;
  /** 0–1 progress toward the projected day total. */
  progress: number;
}

export function computeBurntToday(input: BurntInputs): BurntToday {
  const bmr = input.bmrKcal ?? 0;
  const activity = Math.max(0, input.activityKcalToday ?? 0);
  const fraction = elapsedDayFraction(input.timezone, input.now);
  const burnt = Math.round(bmr * fraction + activity);
  // Daily reference = TDEE (BMR × PAL, NHS-aligned). This matches the
  // Nutrition card's calorie target so both sides of the card speak the
  // same language. A huge gym day can still push past TDEE so the ring
  // keeps filling — we take the max of TDEE and (BMR + activity).
  const tdee = input.tdeeKcal ?? 0;
  const projected = Math.max(1, Math.round(Math.max(tdee, bmr + activity)));
  return {
    burntKcal: burnt,
    projectedDayKcal: projected,
    progress: Math.min(1, burnt / projected),
  };
}

export function computeNetKcal(eatenKcal: number, burntKcal: number): number {
  return Math.round((eatenKcal ?? 0) - (burntKcal ?? 0));
}
