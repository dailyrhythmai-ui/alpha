import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getOnboardingPlan } from "@/server/features/onboarding.functions";
import { getProfileBundle } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { useAuthReady } from "@/hooks/useAuthReady";
import { ProfileEditor } from "@/modules/settings/components/ProfileEditor";
import { useDataSync } from "@/hooks/useDataSync";
import type { Preference, Profile, QuestionPlanItem } from "@/features/onboarding";

export const Route = createFileRoute("/profile")({ component: ProfilePage });

function initials(profile: Profile | null) {
  const source = profile?.first_name || profile?.email || "?";
  return (
    source
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

function ProfilePage() {
  const { ready, user } = useAuthReady();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<Preference[]>([]);
  const [plan, setPlan] = useState<QuestionPlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [bundle, onboardingPlan] = await Promise.all([
      callAuthedServerFn(getProfileBundle),
      callAuthedServerFn(getOnboardingPlan),
    ]);
    if (!bundle || !onboardingPlan) return;
    setProfile(bundle.profile as Profile | null);
    setPreferences(bundle.preferences as Preference[]);
    setPlan(onboardingPlan.questions as QuestionPlanItem[]);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
    let cancelled = false;
    load()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, ready, user, navigate]);

  useDataSync({
    enabled: Boolean(ready && user),
    onRefresh: () => {
      void load();
    },
    realtime: { userId: user?.id, tables: ["user_profiles", "user_preferences"] },
    ignoreSources: ["profile"],
  });

  return (
    <AppShell>
      <section className="mx-auto w-full max-w-lg px-4 pt-8 pb-8">
        <Link
          to="/settings"
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground active:opacity-60"
        >
          <ChevronLeft className="h-4 w-4" />
          Settings
        </Link>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2">
              <Avatar className="h-20 w-20 border-2 border-primary/20">
                <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
                  {initials(profile)}
                </AvatarFallback>
              </Avatar>
              <h1 className="text-xl font-bold text-foreground">
                {profile?.first_name?.trim() || "Your profile"}
              </h1>
              <p className="text-sm text-muted-foreground">{profile?.email ?? ""}</p>
            </div>

            <ProfileEditor profile={profile} preferences={preferences} plan={plan} onSaved={load} />
          </div>
        )}
      </section>
    </AppShell>
  );
}
