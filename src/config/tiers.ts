export type TierId = "free" | "plus" | "pro" | "ultra";

export interface TierConfig {
  id: TierId;
  name: string;
  tagline: string;
  description: string;
  price: string;
  originalPrice?: string;
  priceSuffix?: string;
  numericPrice: number | null;
  order: number;
  status: "live" | "coming_soon";
  promoted?: boolean;
  features: string[];
}

export const tierRegistry: Record<TierId, TierConfig> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Your daily rhythm, supported",
    description: "Basic daily rhythm tracking",
    price: "£0",
    numericPrice: 0,
    order: 1,
    status: "live",
    features: [
      "onboarding",
      "daily rhythm logging",
      "analytics page",
      "habit tracking",
      "notification reminders",
    ],
  },
  plus: {
    id: "plus",
    name: "Alpha",
    tagline: "Deep analytics, deeper understanding",
    description: "Enhanced routines and check-ins",
    price: "£3.99",
    originalPrice: "£10.99",
    priceSuffix: "/month",
    numericPrice: 3.99,
    order: 2,
    status: "live",
    promoted: true,
    features: [
      "including free",
      "aria, your main daily agent",
      "anna, your feedback agent",
      "archie, your analytics agent",
      "daily support calls",
      "message reminders",
      "unlimited in-app conversations",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Helping you change, everyday",
    description: "Full analytics and insights",
    price: "Coming soon",
    numericPrice: null,
    order: 3,
    status: "coming_soon",
    features: [
      "including plus",
      "ellen, your wellbeing coach",
      "dawn, your wake up coach",
      "hugo, your habit coach",
      "medi, your meditation coach",
      "deeper analytics from archie",
      "daily briefing with calendar sync",
      "transport and weather support",
      "whatsapp reminders",
      "access to human coaches",
    ],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    tagline: "Understand your physiology",
    description: "Premium experience with all features",
    price: "Coming soon",
    numericPrice: null,
    order: 4,
    status: "coming_soon",
    features: [
      "including pro",
      "priority support",
      "experimental agents",
      "custom section packs",
      "API access",
    ],
  },
};

export const tierList = Object.values(tierRegistry).sort((a, b) => a.order - b.order);

export function isTierAtLeast(userTier: TierId, requiredTier: TierId): boolean {
  return tierRegistry[userTier].order >= tierRegistry[requiredTier].order;
}
