import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service, Daily Rhythm" },
      {
        name: "description",
        content: "The terms that govern your use of Daily Rhythm.",
      },
    ],
  }),
  component: TermsPage,
});

const UPDATED = "25 May 2026";

function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-12 text-sm leading-relaxed text-foreground">
      <Link to="/" className="text-xs text-muted-foreground hover:underline">
        ← Back
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Terms of Service</h1>
      <p className="mt-1 text-xs text-muted-foreground">Last updated: {UPDATED}</p>

      <h2 className="mt-8 text-base font-semibold">Acceptance</h2>
      <p className="mt-2 text-muted-foreground">
        By creating an account or using Daily Rhythm you agree to these terms. If you do
        not agree, do not use the service.
      </p>

      <h2 className="mt-6 text-base font-semibold">The service</h2>
      <p className="mt-2 text-muted-foreground">
        Daily Rhythm is a personal-routine companion that helps you plan habits,
        reflections, and wake/wind-down routines, with optional AI check-ins. It is not a
        medical, mental health, or emergency service. If you are in crisis, contact local
        emergency services.
      </p>

      <h2 className="mt-6 text-base font-semibold">Your account</h2>
      <p className="mt-2 text-muted-foreground">
        You are responsible for keeping your credentials secure and for activity under
        your account. You must be at least 13 years old (16 in the EU).
      </p>

      <h2 className="mt-6 text-base font-semibold">Acceptable use</h2>
      <p className="mt-2 text-muted-foreground">
        Do not abuse, reverse engineer, scrape, or attempt to disrupt the service. Do not
        upload unlawful content or content that infringes others' rights.
      </p>

      <h2 className="mt-6 text-base font-semibold">AI output</h2>
      <p className="mt-2 text-muted-foreground">
        AI-generated summaries and suggestions may be inaccurate. Use your own judgement.
        We are not liable for decisions made based on AI output.
      </p>

      <h2 className="mt-6 text-base font-semibold">Subscriptions</h2>
      <p className="mt-2 text-muted-foreground">
        The current release is free. If paid plans are introduced, the pricing, renewal,
        and cancellation terms will be presented at point of purchase and managed by the
        relevant app store.
      </p>

      <h2 className="mt-6 text-base font-semibold">Termination</h2>
      <p className="mt-2 text-muted-foreground">
        You can delete your account at any time. We may suspend accounts that breach these
        terms.
      </p>

      <h2 className="mt-6 text-base font-semibold">Disclaimer & liability</h2>
      <p className="mt-2 text-muted-foreground">
        The service is provided "as is" without warranties. To the maximum extent
        permitted by law, we are not liable for indirect or consequential damages.
      </p>

      <h2 className="mt-6 text-base font-semibold">Governing law</h2>
      <p className="mt-2 text-muted-foreground">
        These terms are governed by the laws of England & Wales.
      </p>

      <h2 className="mt-6 text-base font-semibold">Contact</h2>
      <p className="mt-2 text-muted-foreground">support@dailyrhythm.me</p>
    </div>
  );
}