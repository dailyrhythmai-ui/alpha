// Native bridge — safe to import on web. All Capacitor calls are gated on
// `Capacitor.isNativePlatform()` so the web bundle is unaffected.
//
// Wire `initNative()` once at app boot (already done in __root.tsx). On a
// native shell it:
//   1. Requests push permission
//   2. Registers with APNs / FCM
//   3. Calls the `registerDeviceToken` server fn so the dispatcher can reach
//      this device.

import { Capacitor } from "@capacitor/core";
import { registerDeviceToken } from "@/lib/device-tokens.functions";

let initialised = false;

export function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initNative(): Promise<void> {
  if (initialised || !isNative()) return;
  initialised = true;

  // Dynamic imports keep the web bundle clean.
  const [{ PushNotifications }, { App }, { StatusBar, Style }] = await Promise.all([
    import("@capacitor/push-notifications"),
    import("@capacitor/app"),
    import("@capacitor/status-bar"),
  ]);

  try {
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    /* status bar plugin not available on this platform */
  }

  // Push registration
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== "granted") return;

    PushNotifications.addListener("registration", async (token) => {
      const platform = Capacitor.getPlatform(); // "ios" | "android"
      // iOS: APNs token. Android: FCM token. Set provider accordingly.
      const provider = platform === "ios" ? "apns" : "fcm";
      try {
        await registerDeviceToken({
          data: { token: token.value, provider, platform },
        });
      } catch (err) {
        console.warn("[native] registerDeviceToken failed", err);
      }
    });

    PushNotifications.addListener("registrationError", (err) => {
      console.warn("[native] push registrationError", err);
    });

    await PushNotifications.register();
  } catch (err) {
    console.warn("[native] push init failed", err);
  }

  // Re-register on app resume (tokens can rotate)
  App.addListener("resume", () => {
    PushNotifications.register().catch(() => {});
  });

  // Deep-link handler: when the native shell is opened via a universal/custom
  // URL (e.g. OAuth callback, password reset, push tap landing), forward the
  // path+query+hash to the in-app router so the user lands on the right view.
  App.addListener("appUrlOpen", (event: { url: string }) => {
    try {
      const u = new URL(event.url);
      const target = `${u.pathname || "/"}${u.search}${u.hash}`;
      if (target && target !== window.location.pathname + window.location.search + window.location.hash) {
        window.history.pushState({}, "", target);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    } catch (err) {
      console.warn("[native] appUrlOpen parse failed", err);
    }
  });
}
