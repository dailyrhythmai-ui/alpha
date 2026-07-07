import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type NotificationRow = {
  id: string;
  user_id: string;
  title: string | null;
  body: string | null;
  data: Record<string, unknown> | null;
};

// Map an agent_key on the notification payload to the surface where the
// user can act on / log the nudge. Falls back to /analytics (Focus tab).
function hrefForAgent(agentKey: string | undefined): string {
  switch (agentKey) {
    case "wellbeing_agent":
    case "habit_agent":
    case "wake_agent":
    case "meditation_agent":
      return "/progress";
    default:
      return "/analytics";
  }
}

/**
 * Subscribes to realtime INSERTs on public.notifications for the current
 * user and surfaces each one as a top toast. Mount once inside the authed
 * shell.
 */
export function useInAppNotifications() {
  const navigate = useNavigate();
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const showNotificationToast = (row: NotificationRow) => {
      if (!row?.id || seen.current.has(row.id)) return;
      seen.current.add(row.id);

      const data =
        row.data && typeof row.data === "object"
          ? (row.data as Record<string, unknown>)
          : {};
      const agentKey =
        typeof data.agent_key === "string" ? (data.agent_key as string) : undefined;
      const explicitHref =
        typeof data.href === "string" ? (data.href as string) : undefined;
      // Prefer an agent-specific surface (where the user can log/act on
      // the nudge) over the generic /analytics href the planner stamps.
      const href = agentKey ? hrefForAgent(agentKey) : explicitHref;

      const title = row.title ?? "New notification";
      const body = row.body ?? undefined;
      toast.custom(
        (id) => (
          <MarqueeNotification
            title={title}
            body={body}
            actionLabel={href ? "Log it" : undefined}
            onAction={
              href
                ? () => {
                    toast.dismiss(id);
                    navigate({ to: href as never });
                  }
                : undefined
            }
          />
        ),
        { duration: 9000 },
      );
    };

    (async () => {
      const { data } = await supabase.auth.getUser();
      const userId = data.user?.id;
      if (!userId || cancelled) return;

      // Check in_app pref once; if disabled, don't subscribe.
      const { data: pref } = await supabase
        .from("notification_preferences")
        .select("enabled")
        .eq("user_id", userId)
        .eq("channel", "in_app")
        .maybeSingle();
      if (pref && pref.enabled === false) return;

      // Catch-up: surface any notification inserted in the last 2 minutes
      // that we missed because the tab wasn't open at the exact moment.
      const sinceIso = new Date(Date.now() - 2 * 60_000).toISOString();
      const { data: recent } = await supabase
        .from("notifications")
        .select("id, user_id, title, body, data")
        .eq("user_id", userId)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(5);
      if (!cancelled && recent) {
        // Oldest-first so toast stack reads chronologically.
        for (const row of [...recent].reverse()) {
          showNotificationToast(row as NotificationRow);
        }
      }

      channel = supabase
        .channel(`in-app-notifications:${userId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            showNotificationToast(payload.new as NotificationRow);
          },
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [navigate]);
}

/**
 * Toast body that scrolls its text right→left when it overflows the
 * available width, so the full notification is readable inside the narrow
 * pill. Static when the text already fits.
 */
function MarqueeNotification({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [overflow, setOverflow] = useState(false);
  const [reduced, setReduced] = useState(false);

  const text = body ? `${title} — ${body}` : title;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const inner = innerRef.current;
    if (!track || !inner) return;
    const measure = () => {
      setOverflow(inner.scrollWidth > track.clientWidth + 1);
    };
    measure();
    // Re-measure after the toast portal finishes its slide-in animation
    // (sonner mounts off-screen and clientWidth settles on the next frame).
    const raf = requestAnimationFrame(measure);
    const t = window.setTimeout(measure, 250);
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    ro.observe(inner);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      ro.disconnect();
    };
  }, [text]);

  const animate = overflow && !reduced;
  // Scale duration to text length so short overflow scrolls visibly and long
  // text doesn't blur past. 200% travel distance → ~30px/s feel.
  const durationSec = Math.max(8, Math.min(28, text.length * 0.22));

  return (
    <div className="flex w-full max-w-[360px] items-center gap-3 rounded-full border border-white/15 bg-gradient-to-r from-emerald-500/95 to-emerald-600/95 px-4 py-2.5 text-white shadow-lg backdrop-blur">
      <div
        ref={trackRef}
        className="relative flex-1 overflow-hidden"
        style={{ maskImage: "linear-gradient(to right, transparent 0, black 6px, black calc(100% - 6px), transparent 100%)" }}
      >
        <span
          ref={innerRef}
          className={`inline-block whitespace-nowrap text-[13px] font-medium ${animate ? "animate-marquee" : "max-w-full truncate align-bottom"}`}
          style={animate ? { animationDuration: `${durationSec}s` } : undefined}
        >
          {text}
        </span>
      </div>
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 rounded-full bg-white/95 px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-white"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}