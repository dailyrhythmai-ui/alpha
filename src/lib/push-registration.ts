// Push registration seam — not wired yet.
//
// Future:
//   - registerWebPush(): ask Notification.requestPermission(), subscribe
//     to pushManager with the VAPID public key, then upsert the
//     subscription JSON into device_tokens (provider='web').
//   - registerNativePush(): inside a Capacitor build, request permission
//     via @capacitor/push-notifications and upsert the Expo/APNs/FCM
//     token into device_tokens.
//
// Both are intentionally no-ops today so the rest of the app can call
// them without crashing once we light up real push.

export async function registerWebPush(): Promise<void> {
  // no-op until WEB_PUSH_PUBLIC_KEY is configured.
}

export async function registerNativePush(): Promise<void> {
  // no-op until a Capacitor shell exists.
}