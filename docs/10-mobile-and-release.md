# 10 · Mobile & Release

Capacitor wraps the same `dist/` build into native shells. JS/UI changes ship instantly via Lovable Publish for web; native requires `cap sync` + a new store build.

**Bundle ID:** `me.dailyrhythm.app` (locked — cannot change after first App Store upload).
**App name:** Daily Rhythm.

## One-time native setup (local machine)
Needs macOS + Xcode for iOS, Android Studio for Android.

1. Pull the repo from GitHub (Lovable two-way syncs).
2. Install + build:
   ```bash
   npm install
   npm run build
   ```
3. Add native projects (once):
   ```bash
   npx cap add ios
   npx cap add android
   ```
4. Generate icons + splash:
   ```bash
   npx @capacitor/assets generate --iconBackgroundColor "#0b0b12" --splashBackgroundColor "#0b0b12"
   ```
5. Sync web build into native:
   ```bash
   npx cap sync
   ```
6. Open in IDEs:
   ```bash
   npx cap open ios       # Xcode
   npx cap open android   # Android Studio
   ```

## iOS Info.plist (set in Xcode → target → Info)
- `NSMicrophoneUsageDescription` — "Daily Rhythm uses the microphone for your voice check-ins with Aria and the routine agents."
- `NSUserTrackingUsageDescription` — "Daily Rhythm does not track you across other apps."
- Background Modes → **Remote notifications**
- Capabilities: **Push Notifications**, **Sign in with Apple**

## Android manifest
- `android.permission.POST_NOTIFICATIONS` is auto-added by the push plugin (Android 13+).
- App Links: add `<intent-filter>` for `https://dailyrhythm.me`. Not blocking v1.

## Push provisioning
See [09-notifications.md](./09-notifications.md) §Push provisioning checklist.

## Subscriptions
v1 ships free; `SubscriptionGate` is wired but never blocks. When paid tiers come to native, use **RevenueCat** (StoreKit + Play Billing) — Apple and Google require their billing for digital goods.

## Iterating

| In Lovable | Local only |
|---|---|
| All React / UI / server-fn code | `npx cap add ios` / `add android` |
| `capacitor.config.ts` tweaks | Xcode signing, provisioning |
| Push payload + dispatcher logic | APNs key / FCM credentials |
| Adding Capacitor plugins (`bun add`) | Building / submitting `.ipa` / `.aab` |

## Release checklist

### Pre-build
- [ ] `npm run build` clean
- [ ] No `@/mock/agents` imports in production paths
- [ ] `featureFlags.billingEnabled = false`
- [ ] All edge function secrets present (`CRON_SECRET`, `AGENT_TOOL_SECRET`, `ELEVENLABS_API_KEY`, `TWILIO_*`, `FCM_SERVICE_ACCOUNT_JSON`, `LOVABLE_API_KEY`)
- [ ] First admin row inserted into `user_roles`

### iOS
- [ ] Bump `CFBundleShortVersionString` + `CFBundleVersion`
- [ ] Verify Info.plist usage descriptions
- [ ] Push + Sign in with Apple capabilities enabled
- [ ] Archive → App Store Connect
- [ ] App Review notes include test account + mic permission note

### Android
- [ ] Bump `versionCode` + `versionName`
- [ ] `google-services.json` present
- [ ] Signed `.aab` uploaded to Play Console

### Both
- [ ] Privacy + Terms URLs reachable (`/privacy`, `/terms`)
- [ ] Support email reachable (`support@dailyrhythm.me`)
- [ ] Screenshots refreshed

---

## App Store + Google Play listing (verbatim)

Bundle ID: `me.dailyrhythm.app` · App name: **Daily Rhythm**
Subtitle (iOS, 30 chars): **Your day, gently guided**
Short description (Play, 80 chars): **An AI companion that helps you wake well, focus, and wind down — every day.**

### Category
- iOS primary: Health & Fitness · secondary: Lifestyle
- Play primary: Health & Fitness

### Keywords (iOS, 100 chars total, comma-separated)
`routine,habits,sleep,wake up,wind down,morning,meditation,journal,reflection,wellbeing,focus,ai`

### Description (long — works for both stores)
Daily Rhythm is a calm, AI-powered companion for the small routines that shape your day.

Wake up with a gentle voice check-in instead of a jarring alarm. Plan your habits, focus blocks, and meals in a single glance. Wind down with a guided reflection before bed. Every part of Daily Rhythm learns from how your day actually went, not how you wished it had.

**Why people love it**
- Talk, don't type — quick voice check-ins for sleep, mood, habits, and reflections
- Beautiful glass UI with an iOS-style time wheel everywhere
- A single wellness score that combines sleep, habits, focus, and mood
- Smart reminders that respect your timezone and your day
- Private by design — your data is yours, exportable and deletable any time

Daily Rhythm is not a medical or emergency service. If you are in crisis, please contact your local emergency services.

### What's New (v1.0.0)
First public release. Wake, habit, focus and wind-down companions, daily reflection, and a wellness score that adapts to you.

### Support / Marketing URLs
- Support:  https://dailyrhythm.me/support
- Marketing: https://dailyrhythm.me
- Privacy:  https://dailyrhythm.me/privacy
- Terms:    https://dailyrhythm.me/terms

### Age rating
- iOS: 4+
- Play: Everyone

### Data Safety / App Privacy
Collected and **linked to user identity**:
- Email (account)
- User content: routine logs, reflections, voice transcripts of own check-ins
- App activity: in-app actions, diagnostics
- Device identifiers: push token only (APNs / FCM)

**Not collected:** precise location, contacts, photos, advertising ID, browsing history, financial info, HealthKit / Google Fit records.

Encrypted in transit. Users can request export and deletion in-app and via `support@dailyrhythm.me`.

### Sign In with Apple
Required because we offer third-party sign-in (Google). The "Continue with Apple" button is on `/auth` on native.

### Screenshots
Suggested set:
1. Home — wellness score + today's rhythm
2. Wake — talk-to-Dawn voice check-in
3. Habits — analytics + streaks
4. Reflection — wind-down sheet
5. Analytics — weekly trends

Android (Play):
- Phone: at least 2 screenshots, 16:9 or 9:16, 1080×1920 minimum
- Feature graphic: 1024×500 PNG

### Test account for review
- Email: `review@dailyrhythm.me`
- Password: set before submission, share via App Store Connect "App Review" notes
- Notes: voice check-ins use the microphone; please grant mic permission when prompted.
