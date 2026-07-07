import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getOnboardingStatus } from "@/server/features/onboarding.functions";
import { AppShell } from "@/components/app/AppShell";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { useInAppNotifications } from "@/hooks/useInAppNotifications";

export const Route = createFileRoute("/authenticated")({ component: AuthenticatedLayout });

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [ready, setReady] = useState(false);
  useInAppNotifications();
  useEffect(() => {
    let cancelled = false;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session && !cancelled) navigate({ to: "/auth" });
    });
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate({ to: "/auth" });
        return;
      }
      try {
        const status = await callAuthedServerFn(getOnboardingStatus);
        if (status) {
          if (!status.completed && location.pathname !== "/onboarding")
            navigate({ to: "/onboarding" });
          if (status.completed && location.pathname === "/onboarding")
            navigate({ to: "/agents/aria" });
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate, location.pathname]);
  if (!ready)
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  return <AppShell />;
}
