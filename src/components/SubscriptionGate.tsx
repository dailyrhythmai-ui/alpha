import { Link } from "@tanstack/react-router";
import { tierRegistry, isTierAtLeast, type TierId } from "@/config/tiers";
import { type EntitlementTier } from "@/config/entitlements";
import { useEntitlements } from "@/hooks/useEntitlements";

interface SubscriptionGateProps {
  children: React.ReactNode;
  requiredTier: TierId;
  userTier?: TierId;
}

export function SubscriptionGate({ children, requiredTier, userTier }: SubscriptionGateProps) {
  const { tier: rawTier } = useEntitlements();
  const rawEffective = userTier ?? rawTier;
  const effectiveTier: EntitlementTier = rawEffective === "ultra" ? "pro" : rawEffective;
  const requiredEntitlement: EntitlementTier = requiredTier === "ultra" ? "pro" : requiredTier;

  const hasAccess = isTierAtLeast(effectiveTier, requiredEntitlement);

  if (hasAccess) return <>{children}</>;

  const tierName = tierRegistry[requiredTier].name;

  return (
    <div className="relative">
      <div className="pointer-events-none blur-md opacity-70">{children}</div>
      <div className="absolute inset-0 flex items-start justify-center pt-10">
        <div className="glass-card text-center px-6 py-5">
          <p className="text-sm font-semibold text-foreground">Upgrade to {tierName}</p>
          <p className="mt-1 text-xs text-muted-foreground">{tierRegistry[requiredTier].tagline}</p>
          <Link
            to="/subscription"
            className="mt-3 inline-block rounded-full bg-primary px-6 py-2 text-xs font-semibold text-primary-foreground"
          >
            See plans
          </Link>
        </div>
      </div>
    </div>
  );
}
