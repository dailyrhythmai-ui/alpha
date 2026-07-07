/**
 * Compact notice shown above the Wellness sub-tiles (Progress page and
 * Analytics page) when the user is missing the body metrics we need to
 * personalise hydration / nutrition / activity targets:
 *   - date of birth
 *   - height
 *   - weight
 *   - gender
 *
 * Renders nothing once the profile is complete. Tapping "Complete profile"
 * jumps to /home and auto-opens the Body Metrics sheet (same hash the
 * per-tile banner inside WellnessSubCard uses).
 */
import { UserCog } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useWellbeingToday } from "../hooks/useWellbeingToday";

export function ProfileNeededBanner() {
  const { data } = useWellbeingToday();
  const navigate = useNavigate();

  // `profile_complete` is computed server-side from the same four fields
  // (dob / height / weight / gender). Treat unknown as "complete" so we
  // don't flash the banner while the query is loading.
  if (!data || data.profile_complete !== false) return null;

  return (
    <div className="rounded-2xl border border-border/30 bg-muted/10 p-3 backdrop-blur-sm">
      <p className="text-[12px] leading-snug text-foreground/90">
        Add your date of birth, height, weight and gender so we can personalise
        your hydration, nutrition and activity targets.
      </p>
      <button
        type="button"
        onClick={() => {
          void navigate({ to: "/home", hash: "open-body-metrics" });
        }}
        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary/15 px-2.5 py-1.5 text-[11px] font-medium text-primary transition hover:bg-primary/25"
      >
        <UserCog className="h-3 w-3" />
        Complete profile
      </button>
    </div>
  );
}