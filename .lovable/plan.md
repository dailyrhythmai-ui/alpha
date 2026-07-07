# Phase 1 — Fix the foundation (keep /home blurred)

Skipping the home unblur per your note. Two small, isolated fixes.

## 1. Notification countdown — match the planner's status vocabulary

File: `src/lib/next-smart-notification.functions.ts`

The "next nudge" chip filters today's `notification_log` rows by `status === "sent"`, but `notification-planner` (and `notify.ts`) only ever write `"delivered" | "skipped" | "failed"`. So every delivered notification keeps counting down forever instead of moving to the next window.

Change: filter `firedToday` by `status === "delivered"` instead of `"sent"`. Update the doc comment to match.

No other call sites or DB changes — this function is the only consumer of that field.

## 2. `supabase/config.toml` — rename stale function block

The file still has `[functions.nudge-planner]` but the function shipped in `supabase/functions/` is `notification-planner`. Rename the block to `[functions.notification-planner]` (keeping `verify_jwt = false`, since the function authenticates itself via `x-cron-secret`).

## Verification

- Reload `/` and any home card that shows a "next check-in in …" chip — after a notification is delivered today, the chip should advance to the next window instead of staying stuck.
- Build stays green; no schema or edge-function code changes.

Out of scope for this turn: unblurring `/home`, native push (`notify.push.ts`), Capacitor shell. Those are Phases 1.5 → 5 from the earlier plan.
