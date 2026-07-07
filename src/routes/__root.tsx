import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ActiveAgentProvider } from "@/contexts/ActiveAgentContext";
import { GlobalMounts } from "@/modules/agents/GlobalMounts";
import { ensureAgentsRegistered } from "@/modules/agents/registerAll";
import { useTimezoneSync } from "@/hooks/useTimezoneSync";
import { useTheme } from "@/hooks/use-theme";
import { initNative } from "@/lib/native";
import { supabase } from "@/integrations/supabase/client";
import appCss from "../styles.css?url";

// Side-effect: wire every agent's surface contributions into the
// registries before any route mounts. Idempotent.
ensureAgentsRegistered();

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app-gradient px-4">
      <div className="glass-card max-w-md p-8 text-center">
        <h1 className="text-6xl font-bold text-foreground">404</h1>
        <h2 className="mt-3 text-lg font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Daily Rhythm" },
      { name: "description", content: "Your AI companion for a productive and healthy Daily Rhythm" },
      { property: "og:title", content: "Daily Rhythm" },
      { property: "og:description", content: "Your AI companion for a productive and healthy Daily Rhythm" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Daily Rhythm" },
      { name: "twitter:description", content: "Your AI companion for a productive and healthy Daily Rhythm" },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/b041aac3-0b43-467f-9494-02c5768c2b45/id-preview-0a15facc--15cdb6c3-da2d-4a39-874b-bb1c6a1bc38e.lovable.app-1779993294178.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/b041aac3-0b43-467f-9494-02c5768c2b45/id-preview-0a15facc--15cdb6c3-da2d-4a39-874b-bb1c6a1bc38e.lovable.app-1779993294178.png" },
      { name: "theme-color", content: "#ffffff" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Daily Rhythm" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
      { rel: "icon", type: "image/png", sizes: "512x512", href: "/icon-512.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "apple-touch-icon-precomposed", sizes: "180x180", href: "/apple-touch-icon-precomposed.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('daily-rhythm-theme');var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  useTimezoneSync();
  useTheme();
  useEffect(() => {
    // No-op on web; registers push + device token on native shells.
    initNative().catch((e) => console.warn("[native] init failed", e));
    // Validate the cached session against the Auth server. If the session
    // was revoked server-side (session_not_found / invalid_token) the
    // browser is still holding a stale access token that fails every
    // protected edge function with 401. Sign out so the user can sign in
    // fresh instead of seeing endless "unauthenticated" errors.
    (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!data.session) return;
      const probe = await supabase.auth.getUser();
      if (probe.error) {
        console.warn("[auth] stale session, signing out:", probe.error.message);
        await supabase.auth.signOut().catch(() => {});
      }
    })();
  }, []);
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <ActiveAgentProvider>
        <Outlet />
        <GlobalMounts />
        <Toaster richColors position="top-right" />
      </ActiveAgentProvider>
    </QueryClientProvider>
  );
}
