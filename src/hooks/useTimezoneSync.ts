import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { syncTimezone } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

/**
 * Compares the device's IANA timezone (Intl.DateTimeFormat) with the value
 * stored on user_profiles. If they differ — typically because the user
 * travelled or first signed up on a different device — it silently updates
 * user_profiles AND every active agent_routine row, then shows ONE toast
 * informing the user.
 *
 * Why: routine-trigger schedules outbound calls/messages in the user's local
 * zone. A stale stored zone is the #1 cause of off-by-hours dispatch (e.g.
 * dialling a US user at UK 08:00). The browser's Intl is the most reliable
 * signal we have without an extra geolocation step.
 *
 * Runs once per browser session, only when authenticated. Failures are
 * swallowed: this is best-effort housekeeping, never user-blocking.
 */
export function useTimezoneSync(): void {
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    let cancelled = false;

    void (async () => {
      try {
        const { data: sessionRes } = await supabase.auth.getSession();
        if (cancelled || !sessionRes?.session?.user) return;

        let deviceTz: string;
        try {
          deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
          return;
        }
        if (!deviceTz) return;

        const result = await callAuthedServerFn(syncTimezone, {
          data: { timezone: deviceTz },
        });
        if (cancelled || !result) return;

        if (result.updated && result.previous && result.previous !== result.current) {
          toast.message("Timezone updated", {
            description: `Routine reminders now use ${result.current}. Edit in Settings if this is wrong.`,
          });
        }
      } catch (err) {
        // Silent — never block the app on tz housekeeping.
        console.warn("[useTimezoneSync] failed:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);
}
