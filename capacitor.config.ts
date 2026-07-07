import type { CapacitorConfig } from "@capacitor/cli";

// Capacitor wraps the same web build that ships to the browser. The web
// app on your custom domain is unaffected — this config only matters when
// you run `npx cap add ios` / `npx cap add android` locally and build the
// native shells in Xcode / Android Studio.
//
// `server.url` is intentionally NOT set: the native app loads the bundled
// web assets that `npx cap sync` copies in. Set it temporarily to your
// preview URL if you want hot-reload on a real device during development.
const config: CapacitorConfig = {
  appId: "me.dailyrhythm.app",
  appName: "Daily Rhythm",
  webDir: "dist",
  ios: {
    contentInset: "always",
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    SplashScreen: {
      launchShowDuration: 1000,
      backgroundColor: "#0b0b12",
      showSpinner: false,
    },
  },
};

export default config;
