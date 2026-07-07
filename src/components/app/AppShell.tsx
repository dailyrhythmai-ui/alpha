import { Link, Outlet, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { BarChart3, Home, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getOnboardingStatus } from "@/server/features/onboarding.functions";
import { getEnabledSurfaces } from "@/server/features/surfaces";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { variantGradients } from "@/components/GradientOrb";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { useInAppNotifications } from "@/hooks/useInAppNotifications";

type IconNavItem = {
  to: "/home" | "/progress" | "/analytics" | "/settings";
  label: string;
  icon: typeof Home;
  isOrb?: false;
  /** When set, item is hidden unless this agent is active. */
  agentKey?: string;
};
type OrbNavItem = {
  to: "/agents/$slug" | "/analytics";
  params?: { slug: string };
  label: string;
  isOrb: true;
  orbVariant: keyof typeof variantGradients;
  matchPath: string;
  /** Agent key (from public.agents.key) — hides orb if agent is disabled. */
  agentKey: string;
};
type NavItem = IconNavItem | OrbNavItem;

const navItems: NavItem[] = [
  { to: "/home", label: "Home", icon: Home },
  {
    to: "/agents/$slug",
    params: { slug: "aria" },
    label: "aria",
    isOrb: true,
    orbVariant: "default",
    matchPath: "/agents/aria",
    agentKey: "main_agent",
  },
  { to: "/progress", label: "Progress", icon: BarChart3 },
  {
    // Insights tab — rendered as an Archie orb that links to the analytics page.
    to: "/analytics",
    label: "archie",
    isOrb: true,
    orbVariant: "orange",
    matchPath: "/analytics",
    agentKey: "analytics_agent",
  },
  { to: "/settings", label: "Settings", icon: Settings },
];

// Module-level cache so the auth/onboarding probe runs once per app load
// and survives tab switches. Tearing this down on every navigation was
// killing in-flight WebRTC agent sessions (the pill / audio went silent
// whenever a transient serverFn error triggered window.location.assign).
let shellReadyOnce = false;

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const [ready, setReady] = useState(shellReadyOnce);
  const { enabledAgents } = useEnabledAgents();
  const hideNav = location.pathname.startsWith("/onboarding");

  // Surface dispatched Smart Notifications as top toasts the moment they
  // hit `public.notifications` via realtime. Quiet hours + channel prefs
  // are enforced server-side; anything that lands here is meant to
  // prompt the user now.
  useInAppNotifications();

  useEffect(() => {
    if (shellReadyOnce) return;
    let cancelled = false;
    // Hard reload ONLY for auth transitions (sign-out / missing session).
    // Everything else uses a soft client navigation so we never tear down
    // the ConversationProvider / WebRTC peer mounted at the root.
    const hardRedirect = (path: string) => window.location.assign(path);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") hardRedirect("/auth");
    });
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        hardRedirect("/auth");
        return;
      }
      try {
        const [status, surf] = await Promise.all([
          callAuthedServerFn(getOnboardingStatus),
          callAuthedServerFn(getEnabledSurfaces).catch(
            () => ({}) as Record<string, boolean>,
          ),
        ]);
        const onboardingEnabled = surf?.["onboarding"] === true;
        if (
          status &&
          onboardingEnabled &&
          !status.completed &&
          location.pathname !== "/onboarding"
        ) {
          // Soft navigate — don't blow away root providers.
          window.history.replaceState(null, "", "/onboarding");
          window.location.assign("/onboarding");
          return;
        }
        if (!cancelled) {
          shellReadyOnce = true;
          setReady(true);
        }
      } catch (err) {
        // Transient serverFn / network failure — do NOT log the user out
        // and do NOT hard-reload (that kills an active agent call).
        console.warn("[AppShell] onboarding/surfaces probe failed", err);
        if (!cancelled) {
          shellReadyOnce = true;
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [location.pathname]);

  if (!ready) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const visibleNavItems = navItems.filter((item) => {
    // Agent gate — hide while loading to avoid flashing disabled CTAs.
    // Applies to orbs (always have an agentKey) and to icon items that
    // opt in via an agentKey.
    const agentKey = item.isOrb ? item.agentKey : item.agentKey;
    if (agentKey) {
      if (!enabledAgents) return false;
      if (!enabledAgents.has(agentKey)) return false;
    }
    return true;
  });

  return (
    <div className="min-h-[100dvh] bg-background">
      <main className={cn(!hideNav && "pb-[var(--app-shell-nav-offset)]")}>
        {children ?? <Outlet />}
      </main>
      {!hideNav && (
        <nav
          aria-label="Primary"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          className="fixed inset-x-0 bottom-0 z-[9999] border-t border-white/10 bg-background/30 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.25)]"
        >
          <div className="mx-auto flex w-full max-w-lg items-center justify-around">
            {visibleNavItems.map((item) => {
              const matchTarget = item.isOrb ? item.matchPath : item.to;
              const isActive =
                location.pathname === matchTarget ||
                location.pathname.startsWith(`${matchTarget}/`);
              if (item.isOrb) {
                const gradient = variantGradients[item.orbVariant] ?? variantGradients.default;
                return (
                  <Link
                    key={item.matchPath}
                    to={item.to}
                    params={item.params}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    className="flex min-w-[56px] flex-col items-center gap-1 px-3 py-3 touch-manipulation"
                  >
                    <div
                      className={cn(
                        "h-6 w-6 rounded-full shadow-md transition-opacity",
                        gradient,
                        !isActive && "opacity-50",
                      )}
                    />
                    <span
                      className={cn(
                        "text-[10px] font-medium",
                        isActive ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              }
              const Icon = item.icon;
              const isHome = item.to === "/home";
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-w-[56px] flex-col items-center gap-1 px-3 py-3 touch-manipulation",
                    isHome && "blur-[1.5px] opacity-40",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-colors",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}
                    strokeWidth={isActive ? 2.25 : 1.75}
                  />
                  <span
                    className={cn(
                      "text-[10px] font-medium",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
