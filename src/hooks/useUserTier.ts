import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TierId } from "@/config/tiers";

export function useUserTier(): { tier: TierId; loading: boolean } {
  const { data, isLoading } = useQuery({
    queryKey: ["user-tier"],
    queryFn: async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return "plus" as TierId;

      const { data: sub } = await supabase
        .from("user_subscriptions")
        .select("tier")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      return ((sub?.tier as TierId | undefined) ?? "plus") as TierId;
    },
    staleTime: 300_000,
  });

  return { tier: data ?? "plus", loading: isLoading };
}
