// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // This project's server functions live under `src/server/**` and are imported
  // from client files via `callAuthedServerFn` (RPC-bridged at build time).
  // Disable the default import-protection so those imports aren't rejected by
  // the dev/build pipeline.
  tanstackStart: {
    importProtection: { enabled: false },
  },
});
