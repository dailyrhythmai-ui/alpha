import { isTierAtLeast } from "@/config/tiers";

export type EntitlementTier = "free" | "plus" | "pro";

export type DeliveryChannel = "in_app" | "push" | "message" | "call" | "whatsapp";

const TIER_CHANNELS: Record<EntitlementTier, DeliveryChannel[]> = {
  free: ["in_app", "push"],
  plus: ["in_app", "push", "message", "call"],
  pro: ["in_app", "push", "message", "call", "whatsapp"],
};

export type FeatureKey =
  | "proactive_checkins"
  | "daily_focus"
  | "external_channels"
  | "unlimited_conversations"
  | "analytics_premium"
  | "analytics_talk"
  | "advanced_analytics"
  | "calendar_sync"
  | "transport_weather"
  | "whatsapp_reminders";

const FEATURE_MIN_TIER: Record<FeatureKey, EntitlementTier> = {
  proactive_checkins: "plus",
  daily_focus: "plus",
  external_channels: "plus",
  unlimited_conversations: "plus",
  analytics_premium: "plus",
  analytics_talk: "plus",
  advanced_analytics: "plus",
  calendar_sync: "plus",
  transport_weather: "plus",
  whatsapp_reminders: "plus",
};

export function getAllowedChannels(tier: EntitlementTier): DeliveryChannel[] {
  return TIER_CHANNELS[tier];
}

export function canUseChannel(tier: EntitlementTier, channel: DeliveryChannel): boolean {
  return TIER_CHANNELS[tier].includes(channel);
}

export function canAccessFeature(tier: EntitlementTier, feature: FeatureKey): boolean {
  return isTierAtLeast(tier, FEATURE_MIN_TIER[feature]);
}

export function getMinTierForFeature(feature: FeatureKey): EntitlementTier {
  return FEATURE_MIN_TIER[feature];
}

export function getAgentVariant(_agentName: string, tier: EntitlementTier): "lite" | "full" {
  return tier === "free" ? "lite" : "full";
}

const FREE_CHECKIN_LIMIT = 3;

export function canCreateCheckin(tier: EntitlementTier, currentCount: number): boolean {
  if (isTierAtLeast(tier, "plus")) return true;
  return currentCount < FREE_CHECKIN_LIMIT;
}
