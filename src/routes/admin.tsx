import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  beforeLoad: async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) throw redirect({ to: "/auth" });
    const { data, error } = await supabase.rpc("has_role", {
      _user_id: userData.user.id,
      _role: "org_admin",
    });
    if (error || !data) throw redirect({ to: "/home" });
  },
  component: () => (
    <div className="min-h-[100dvh] bg-background p-6">
      <Outlet />
    </div>
  ),
});
