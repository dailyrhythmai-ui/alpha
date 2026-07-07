import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, Check } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app/AppShell";
import { AppButton } from "@/design-system";
import { stagger, fadeUp } from "@/lib/motion";
import { tierList, type TierId } from "@/config/tiers";
import { useUserTier } from "@/hooks/useUserTier";

export const Route = createFileRoute("/subscription")({
  head: () => ({
    meta: [
      { title: "Subscription, Daily Rhythm" },
      { name: "description", content: "Choose the plan that fits your daily rhythm." },
    ],
  }),
  component: SubscriptionPage,
});

function SubscriptionPage() {
  const { tier, loading } = useUserTier();

  const planCards = tierList.filter((t) => t.id !== "ultra");
  const ultra = tierList.find((t) => t.id === "ultra")!;

  const handleCta = (planTier: TierId) => {
    if (planTier === tier) return;
    toast("Coming soon, plan upgrades will be available soon");
  };

  const getCtaLabel = (planTier: TierId) => {
    if (planTier === tier) return "Current Plan";
    const order: TierId[] = ["free", "plus", "pro"];
    if (order.indexOf(planTier) < order.indexOf(tier)) return "Downgrade";
    const plan = tierList.find((p) => p.id === planTier);
    return plan?.status === "coming_soon" ? "Coming soon" : `Upgrade to ${plan?.name}`;
  };

  return (
    <AppShell>
      <div className="bg-app-gradient">
        <section className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-8">
          <Link
            to="/settings"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground active:opacity-60"
          >
            <ChevronLeft className="h-4 w-4" />
            Settings
          </Link>

          <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
            <motion.div variants={fadeUp} className="text-center space-y-3">
              <h1 className="text-2xl font-bold text-foreground">Subscription</h1>
              {!loading && (
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-5 py-2">
                  <span className="text-sm text-muted-foreground">You're on</span>
                  <span className="text-base font-bold text-primary capitalize">{tier}</span>
                </div>
              )}
            </motion.div>

            <motion.div variants={fadeUp} className="glass-card p-5 text-center">
              <p className="text-sm text-foreground font-medium">
                100% of your subscription goes straight into making your daily rhythm better.
              </p>
              <p className="text-xs text-muted-foreground mt-1.5">
                No profit. All funds go towards new features, better agents, and a smoother rhythm
                for you.
              </p>
            </motion.div>

            {planCards.map((plan) => {
              const isCurrent = plan.id === tier;
              return (
                <motion.div
                  key={plan.id}
                  variants={fadeUp}
                  className={cn(
                    "glass-card overflow-hidden transition-all",
                    plan.promoted &&
                      "ring-1 ring-primary/40 shadow-[0_0_24px_-6px_hsl(var(--primary)/0.25)]",
                    isCurrent && "ring-1 ring-primary/30",
                    plan.status === "coming_soon" && "opacity-50 pointer-events-none",
                  )}
                >
                  <div className="px-5 pt-5 pb-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground">{plan.name}</h3>
                      {isCurrent && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
                          Active
                        </span>
                      )}
                      {plan.promoted && !isCurrent && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
                          Recommended
                        </span>
                      )}
                      {plan.status === "coming_soon" && (
                        <span className="rounded-full bg-muted/40 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Coming soon
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{plan.tagline}</p>
                    <div className="mt-2">
                      {plan.originalPrice && (
                        <span className="text-sm text-muted-foreground line-through mr-1.5">
                          {plan.originalPrice}
                        </span>
                      )}
                      <span className="text-2xl font-bold text-foreground">{plan.price}</span>
                      {plan.priceSuffix && (
                        <span className="text-sm text-muted-foreground">{plan.priceSuffix}</span>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-4 grid grid-cols-1 gap-1.5">
                    {plan.features.map((label) => (
                      <div key={label} className="flex items-start gap-2 text-[13px]">
                        <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary/80" />
                        <span className="text-foreground/80">{label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="px-5 pb-5">
                    <AppButton
                      className="w-full"
                      size="sm"
                      variant={isCurrent ? "secondary" : plan.promoted ? "primary" : "glass"}
                      disabled={isCurrent}
                      onClick={() => handleCta(plan.id)}
                    >
                      {getCtaLabel(plan.id)}
                    </AppButton>
                  </div>
                </motion.div>
              );
            })}

            <motion.div
              variants={fadeUp}
              className="opacity-60 pointer-events-none rounded-2xl p-[1px] bg-gradient-to-br from-[hsl(220,80%,35%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)] shadow-[0_8px_32px_-8px_hsl(200,80%,45%,0.45)]"
            >
              <div className="relative overflow-hidden rounded-[15px] p-5 bg-gradient-to-br from-[hsl(220,80%,35%)] via-[hsl(210,80%,45%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)]">
                <div className="absolute inset-0 bg-background/30 backdrop-blur-xl" />
                <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
                <div className="relative z-10 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-white">{ultra.name}</h3>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">
                      Coming soon
                    </span>
                  </div>
                  <p className="text-sm text-white/75">{ultra.tagline}</p>
                </div>
              </div>
            </motion.div>

            <motion.div variants={fadeUp} className="text-center pb-4">
              <AppButton
                variant="ghost"
                size="sm"
                onClick={() => toast("Coming soon, billing management will be available soon")}
              >
                Manage billing
              </AppButton>
            </motion.div>
          </motion.div>
        </section>
      </div>
    </AppShell>
  );
}
