import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { SupportHomeCard, AppNotificationsCard } from "@/features/support";

export const Route = createFileRoute("/support")({ component: SupportPage });

function SupportPage() {
  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-6 px-4 pb-10 pt-7">
          <Link
            to="/settings"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground active:opacity-60"
          >
            <ChevronLeft className="h-4 w-4" />
            Settings
          </Link>

          <header className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">
                Notifications
              </p>
              <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-foreground">
                How your agents reach you
              </h1>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Scheduled outbound check-ins via SMS, WhatsApp, or call. For in-app, see Smart
                notifications below.
              </p>
            </div>
          </header>

          <SupportHomeCard />
          <AppNotificationsCard />
        </section>
      </div>
    </AppShell>
  );
}
