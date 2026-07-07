import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { GradientOrb } from "@/components/GradientOrb";
import { useAuthReady } from "@/hooks/useAuthReady";
import { getOnboardingStatus } from "@/server/features/onboarding.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Daily Rhythm, Your AI Companion" },
      {
        name: "description",
        content: "Structure and track your daily routines with AI voice agents aria and archie.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const navigate = useNavigate();
  const { ready, user } = useAuthReady();

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const status = await callAuthedServerFn(getOnboardingStatus);
        if (cancelled || !status) return;
        navigate({ to: status.completed ? "/agents/aria" : "/onboarding" });
      } catch {
        /* stay on landing if status check fails */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user, navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6">
      <div className="mx-auto flex max-w-lg flex-col items-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1 }}
        >
          <GradientOrb className="h-72 w-72 sm:h-80 sm:w-80" />
        </motion.div>
        <motion.div
          className="mt-6 flex flex-col items-center gap-4"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
        >
          <p className="text-xs text-muted-foreground/60">aria</p>
          <p className="max-w-xs text-center text-sm text-muted-foreground">
            Your AI companion for a productive and healthy daily rhythm.
          </p>
          <Link
            to="/auth"
            className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-gradient-to-r from-[hsl(220,80%,35%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)] px-8 text-base font-semibold text-white"
          >
            Get Started
          </Link>
        </motion.div>
      </div>
      <p className="absolute bottom-6 text-xs text-muted-foreground/60">powered by hexai</p>
    </div>
  );
}
