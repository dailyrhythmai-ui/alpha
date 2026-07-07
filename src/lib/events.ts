export const ARIA_DATA_CHANGED = "aria:data-changed";
const CHANNEL_NAME = "aria-data";

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      window.dispatchEvent(new CustomEvent(ARIA_DATA_CHANGED, { detail: event.data }));
    };
  }
  return channel;
}

export function notifyDataChanged(detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ARIA_DATA_CHANGED, { detail }));
  // Back-compat: legacy listeners still on these channels.
  window.dispatchEvent(new CustomEvent("progress:updated", { detail }));
  window.dispatchEvent(new CustomEvent("support:updated", { detail }));
  getChannel()?.postMessage(detail ?? {});
}

// Initialize listener on import (subscribers via window event still work)
if (typeof window !== "undefined") getChannel();
