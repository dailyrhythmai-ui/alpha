import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Bell, ChevronRight, Circle, CreditCard, FlaskConical, MessageSquare, User } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { useTheme } from "@/hooks/use-theme";
import { getProfileBundle } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { useAuthReady } from "@/hooks/useAuthReady";
import type { Profile } from "@/features/onboarding";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings, Daily Rhythm" },
      {
        name: "description",
        content: "Manage your account, profile, reminders, subscription, feedback, and agents.",
      },
    ],
  }),
  component: SettingsPage,
});

const MENU_ITEMS = [
  { to: "/profile" as const, label: "Profile", icon: User },
  { to: "/subscription" as const, label: "Subscription", icon: CreditCard, disabled: true },
  { to: "/support" as const, label: "Notifications", icon: Bell },
  { to: "/feedback" as const, label: "Feedback", icon: MessageSquare },
  { to: "/agents" as const, label: "Agents", icon: Circle, disabled: true },
];

function SettingsPage() {
  const navigate = useNavigate();
  const { ready, user } = useAuthReady();
  const { theme, toggle } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    callAuthedServerFn(getProfileBundle).then((bundle) => {
      if (bundle) setProfile(bundle.profile as Profile | null);
    });
  }, [ready, user, navigate]);

  const displayName = profile?.first_name || null;
  const initials = (displayName || email || "?").slice(0, 2).toUpperCase();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  return (
    <AppShell>
      <div className="bg-app-gradient h-[calc(100dvh-var(--app-shell-nav-offset))] overflow-hidden">
        <div className="mx-auto flex h-full w-full max-w-lg flex-col gap-5 px-4 pt-6 pb-4">
          {/* Avatar header */}
          <Link to="/profile" className="block active:opacity-70">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center gap-2"
            >
              <Avatar className="h-20 w-20 border-2 border-primary/20">
                <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <h1 className="text-xl font-bold text-foreground">{displayName || "Your profile"}</h1>
              {email && <p className="text-sm text-muted-foreground">{email}</p>}
            </motion.div>
          </Link>

          <div className="flex flex-col gap-4">
            {/* Appearance toggle */}
            <div className="glass-card p-4 flex items-center gap-3">
              <span className="flex-1 text-sm font-medium text-foreground">Appearance</span>
              <button
                onClick={toggle}
                aria-label="Toggle theme"
                className={`relative h-7 w-12 rounded-full transition-colors ${
                  theme === "dark" ? "bg-primary" : "bg-primary/40"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition-transform ${
                    theme === "dark" ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Menu */}
            <div className="glass-card divide-y divide-border/50">
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                if (item.disabled) {
                  return (
                    <div
                      key={item.to}
                      aria-disabled="true"
                      className="flex items-center gap-3 p-4 pointer-events-none select-none opacity-70 blur-md"
                    >
                      <Icon className="h-5 w-5 text-muted-foreground" />
                      <span className="flex-1 text-sm font-medium text-foreground">{item.label}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
                    </div>
                  );
                }
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex items-center gap-3 p-4 active:bg-muted/50 hover:bg-primary/10 hover:text-primary transition-colors"
                  >
                    <Icon className="h-5 w-5 text-muted-foreground" />
                    <span className="flex-1 text-sm font-medium text-foreground">{item.label}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
                  </Link>
                );
              })}
              <Link
                to="/agents/$slug"
                params={{ slug: "roxy" }}
                className="flex items-center gap-3 p-4 active:bg-muted/50 hover:bg-primary/10 hover:text-primary transition-colors"
              >
                <FlaskConical className="h-5 w-5 text-muted-foreground" />
                <span className="flex-1 text-sm font-medium text-foreground">Experimental</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
              </Link>
            </div>

            {/* Sign out */}
            <button
              onClick={handleSignOut}
              className="glass-card flex w-full items-center justify-center gap-2 px-5 py-4 text-sm font-medium text-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
