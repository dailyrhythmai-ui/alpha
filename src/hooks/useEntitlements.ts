import { useUserTier } from "@/hooks/useUserTier";
import {
  getAllowedChannels,
  canUseChannel as _canUseChannel,
  canAccessFeature,
  getAgentVariant,
  type DeliveryChannel,
  type EntitlementTier,
  type FeatureKey,
} from "@/config/entitlements";

export function useEntitlements() {
  const { tier, loading } = useUserTier();

  const entitlementTier: EntitlementTier = tier === "ultra" ? "pro" : tier;

  return {
    tier,
    loading,
    canAccess: (feature: FeatureKey) => canAccessFeature(entitlementTier, feature),
    allowedChannels: getAllowedChannels(entitlementTier),
    canUseChannel: (channel: DeliveryChannel) => _canUseChannel(entitlementTier, channel),
    agentVariant: (agentName: string) => getAgentVariant(agentName, entitlementTier),
  };
}
