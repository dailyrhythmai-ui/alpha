import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Lock, Loader2, Mail } from "lucide-react";
import { GradientOrb } from "@/components/GradientOrb";
import { GlassSheet } from "@/design-system/GlassSheet";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { getOnboardingStatus } from "@/server/features/onboarding.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Daily Rhythm" },
      { name: "description", content: "Create your account or sign in to Daily Rhythm." },
    ],
  }),
  component: AuthPage,
});

const THROTTLE_MAX = 5;
const THROTTLE_WINDOW_MS = 60_000;
const attemptsByForm: Record<string, { times: number[] }> = {};

function recordAttempt(formKey: string) {
  const now = Date.now();
  const bucket = (attemptsByForm[formKey] ??= { times: [] });
  bucket.times = bucket.times.filter((t) => now - t < THROTTLE_WINDOW_MS);
  if (bucket.times.length >= THROTTLE_MAX)
    return { allowed: false, retryInMs: THROTTLE_WINDOW_MS - (now - bucket.times[0]) };
  bucket.times.push(now);
  return { allowed: true, retryInMs: 0 };
}

function friendlyError(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials") || m.includes("user not found"))
    return "Email or password is incorrect.";
  if (m.includes("email not confirmed"))
    return "Please confirm your email before signing in. Check your inbox.";
  if (m.includes("user already registered"))
    return "If that email is available, we'll send a confirmation link.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Please wait a moment and try again.";
  return "Something went wrong. Please try again.";
}

async function routeAfterAuth(navigate: (opts: { to: string }) => void) {
  try {
    const status = await callAuthedServerFn(getOnboardingStatus);
    if (!status) return;
    navigate({ to: status.completed ? "/agents/aria" : "/onboarding" });
  } catch {
    // If onboarding status fails (stale session, network), don't kick the
    // user into a protected route — leave them on /auth so they can retry.
  }
}

function AuthPage() {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  useEffect(() => {
    // Only react to fresh SIGNED_IN events. Do NOT auto-redirect on an
    // existing/stale session — the user may be intentionally on /auth
    // (e.g. to sign out, switch account, or after a 401).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) routeAfterAuth(navigate);
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  const toggleMode = () => {
    setIsSignUp((v) => !v);
    setError(null);
    setSignUpSuccess(false);
    setForgotMode(false);
    setResetSent(false);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const gate = recordAttempt(`reset:${email.toLowerCase()}`);
    if (!gate.allowed) {
      setError(`Too many attempts. Try again in ${Math.ceil(gate.retryInMs / 1000)}s.`);
      return;
    }
    setLoading(true);
    setError(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (resetError && resetError.message.toLowerCase().includes("rate limit"))
      setError(friendlyError(resetError.message));
    else setResetSent(true);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const gate = recordAttempt(`${isSignUp ? "signup" : "signin"}:${email.toLowerCase()}`);
    if (!gate.allowed) {
      setError(`Too many attempts. Try again in ${Math.ceil(gate.retryInMs / 1000)}s.`);
      return;
    }
    setLoading(true);
    setError(null);
    if (isSignUp) {
      const { error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (authError && !authError.message.toLowerCase().includes("user already registered"))
        setError(friendlyError(authError.message));
      else setSignUpSuccess(true);
      setLoading(false);
      return;
    }
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) setError(friendlyError(authError.message));
    else await routeAfterAuth(navigate);
    setLoading(false);
  };

  async function continueWithGoogle() {
    setLoading(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) setError("Something went wrong. Please try again.");
    setLoading(false);
  }

  async function continueWithApple() {
    setLoading(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("apple", {
      redirect_uri: window.location.origin,
    });
    if (result.error) setError("Something went wrong. Please try again.");
    setLoading(false);
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-5">
      <div className="flex w-full max-w-lg flex-col items-center">
        <div className="mb-3 flex flex-col items-center gap-1.5">
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white/90 backdrop-blur-sm">
            Alpha
          </span>
          <p className="max-w-[16rem] text-center text-[11px] leading-snug text-muted-foreground">
            You're using an early alpha. Please share feedback to help us improve.
          </p>
        </div>
        <motion.div
          className="mt-4"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1 }}
        >
          <GradientOrb className="h-72 w-72 sm:h-96 sm:w-96" />
        </motion.div>
        <div className="mt-3 flex w-full flex-col items-center gap-2.5">
          <p className="text-sm text-muted-foreground">Daily Rhythm</p>
          {signUpSuccess ? (
            <div className="w-full space-y-3 py-4 text-center">
              <p className="text-sm text-success">Account created! Check your email to confirm.</p>
              <button
                onClick={toggleMode}
                className="text-xs font-medium text-primary touch-manipulation"
              >
                Go to Sign In
              </button>
            </div>
          ) : forgotMode ? (
            <div className="w-full space-y-2">
              {resetSent ? (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-sm text-success">Reset link sent! Check your email.</p>
                  <button
                    onClick={() => {
                      setForgotMode(false);
                      setResetSent(false);
                    }}
                    className="text-xs font-medium text-primary touch-manipulation"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="w-full space-y-2">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="email"
                      placeholder="Email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-9 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring touch-manipulation"
                    />
                  </div>
                  {error && <p className="text-center text-xs text-destructive">{error}</p>}
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-9 w-full items-center justify-center rounded-full bg-gradient-to-r from-[hsl(220,80%,35%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)] text-sm font-semibold text-white disabled:opacity-50 touch-manipulation"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Reset Link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError(null);
                    }}
                    className="w-full text-center text-xs text-muted-foreground touch-manipulation"
                  >
                    Back to <span className="font-medium text-primary">Sign in</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {isSignUp ? (
                  "Create your account to get started."
                ) : (
                  <>
                    Welcome back. Sign in to continue.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setError(null);
                      }}
                      className="text-xs font-medium text-primary hover:underline touch-manipulation"
                    >
                      Forgot?
                    </button>
                  </>
                )}
              </p>
              <form onSubmit={handleSubmit} className="w-full space-y-2">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-9 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring touch-manipulation"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="h-9 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring touch-manipulation"
                  />
                </div>
                {error && <p className="text-center text-xs text-destructive">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-9 w-full items-center justify-center rounded-full bg-gradient-to-r from-[hsl(220,80%,35%)] via-[hsl(200,80%,55%)] to-[hsl(145,72%,42%)] text-sm font-semibold text-white disabled:opacity-50 touch-manipulation"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isSignUp ? (
                    "Create Account"
                  ) : (
                    "Sign In"
                  )}
                </button>
              </form>
              <div className="flex w-full gap-2">
                <button
                  type="button"
                  onClick={continueWithGoogle}
                  disabled={loading}
                  className="flex h-9 flex-1 items-center justify-center rounded-full border border-input text-xs font-medium text-muted-foreground disabled:opacity-50"
                >
                  Google
                </button>
                <button
                  type="button"
                  onClick={continueWithApple}
                  disabled={loading}
                  className="flex h-9 flex-1 items-center justify-center rounded-full border border-input text-xs font-medium text-muted-foreground disabled:opacity-50"
                >
                  Apple
                </button>
              </div>
              <button
                onClick={toggleMode}
                className="group text-xs text-muted-foreground touch-manipulation"
              >
                {isSignUp ? (
                  <>
                    Already have an account?{" "}
                    <span className="font-medium text-primary group-hover:underline">Sign in</span>
                  </>
                ) : (
                  <>
                    Don&apos;t have an account?{" "}
                    <span className="font-medium text-primary group-hover:underline">Sign up</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setInstallOpen(true)}
        className="mt-4 text-xs text-primary touch-manipulation"
      >
        Want this on your home screen?
      </button>
      <GlassSheet
        open={installOpen}
        onOpenChange={setInstallOpen}
        title="Add to Home Screen"
        size="comfortable"
      >
        <div className="space-y-5 pb-2 text-sm text-foreground">
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Apple (iPhone / iPad)
            </h3>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90">
              <li>Open this page in Safari (it only works in Safari, not Chrome).</li>
              <li>Tap the Share button (a square with an upward arrow) at the bottom.</li>
              <li>Scroll down and tap Add to Home Screen.</li>
              <li>Name the shortcut, then tap Add in the top right.</li>
            </ol>
          </section>
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Android
            </h3>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90">
              <li>Open this page in Google Chrome.</li>
              <li>Tap the menu icon (three vertical dots) in the top right.</li>
              <li>Tap Add to Home screen.</li>
              <li>Rename the shortcut if you like, then tap Add.</li>
            </ol>
          </section>
        </div>
      </GlassSheet>
    </div>
  );
}
