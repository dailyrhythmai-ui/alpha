/**
 * Pro placeholder rows shown in the Profile editor for features that aren't
 * implemented yet (delivery method + content style per routine). Rendered
 * disabled with a "Pro · Coming soon" pill — pure UI, no DB writes.
 */
import type { ReactNode } from "react";
import { createElement } from "react";
import { HeartPulse, Moon } from "lucide-react";

export type PlaceholderOption = { value: string; label: string };
export type PlaceholderGroup = { title: string; options: PlaceholderOption[] };
export type PlaceholderRow = {
  key: string;
  label: string;
  description?: string;
  accent?: "blue" | "teal" | "orange" | "gold";
  icon?: ReactNode;
  options?: PlaceholderOption[];
  groups?: PlaceholderGroup[];
};

const SUMMARY_DELIVERY: PlaceholderOption[] = [
  { value: "notification", label: "Notification" },
  { value: "message", label: "Message" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "call", label: "Call" },
];

const WAKE_CONTENT: PlaceholderOption[] = [
  { value: "motivation", label: "Motivation" },
  { value: "humour", label: "Humour" },
  { value: "neutral", label: "Neutral" },
  { value: "gentle", label: "Gentle" },
];

const WIND_DOWN_CONTENT: PlaceholderOption[] = [
  { value: "breathing", label: "Breathing" },
  { value: "meditation", label: "Meditation" },
  { value: "sleep_story", label: "Sleep story" },
  { value: "screen_disconnect", label: "Screen disconnect" },
  { value: "reflection", label: "Reflection" },
  { value: "pillow_talk", label: "Pillow talk" },
];

/**
 * Keyed by the canonical UI section name we render in ProfileEditor.
 */
export const PRO_PLACEHOLDERS: Record<string, PlaceholderRow[]> = {
  "Wake up": [
    {
      key: "wake_pro",
      label: "Wake-up message",
      description:
        "Message, WhatsApp or a Pro voice agent that calls you, with the tone you want.",
      accent: "gold",
      groups: [
        { title: "Delivery", options: SUMMARY_DELIVERY },
        { title: "Style", options: WAKE_CONTENT },
      ],
    },
  ],
  Work: [
    {
      key: "smart_commute_pro",
      label: "Smart commute",
      description:
        "Live transport + weather woven into your morning, leave times, delays and a quick heads-up.",
      accent: "blue",
      groups: [
        { title: "Delivery", options: SUMMARY_DELIVERY },
        {
          title: "Signals",
          options: [
            { value: "leave_time", label: "Leave time" },
            { value: "delays", label: "Delays" },
            { value: "weather", label: "Weather" },
            { value: "alt_route", label: "Alt route" },
          ],
        },
      ],
    },
  ],
  "Wind down": [
    {
      key: "wind_down_pro",
      label: "Wind-down message",
      description:
        "Message, WhatsApp or a Pro voice agent that winds you down, with the content you want.",
      accent: "blue",
      icon: createElement(Moon, { className: "h-4 w-4" }),
      groups: [
        { title: "Delivery", options: SUMMARY_DELIVERY },
        { title: "Content", options: WIND_DOWN_CONTENT },
      ],
    },
  ],
  Wellness: [
    {
      key: "summary_delivery",
      label: "Wellness coach",
      description:
        "Ellen sends your wellbeing recap, message, WhatsApp or a Pro voice call.",
      accent: "orange",
      icon: createElement(HeartPulse, { className: "h-4 w-4" }),
      groups: [{ title: "Delivery", options: SUMMARY_DELIVERY }],
    },
  ],
};
