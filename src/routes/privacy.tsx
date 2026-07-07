import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy, Daily Rhythm" },
      {
        name: "description",
        content:
          "How Daily Rhythm collects, uses, stores, and protects your personal data.",
      },
    ],
  }),
  component: PrivacyPage,
});

const UPDATED = "25 May 2026";

function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-12 text-sm leading-relaxed text-foreground">
      <Link to="/" className="text-xs text-muted-foreground hover:underline">
        ← Back
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Privacy Policy</h1>
      <p className="mt-1 text-xs text-muted-foreground">Last updated: {UPDATED}</p>

      <h2 className="mt-8 text-base font-semibold">Who we are</h2>
      <p className="mt-2 text-muted-foreground">
        Daily Rhythm ("we", "us") is a personal-routine companion app. The data controller
        is the Daily Rhythm team. Contact: support@dailyrhythm.me.
      </p>

      <h2 className="mt-6 text-base font-semibold">What we collect</h2>
      <ul className="mt-2 list-disc pl-5 text-muted-foreground space-y-1">
        <li>Account: email, optional display name, hashed password.</li>
        <li>
          Routine data you enter or speak to the app (sleep, habits, reflections, voice
          transcripts of your check-ins).
        </li>
        <li>
          Device data needed to deliver notifications (push token, platform, timezone).
        </li>
        <li>
          Diagnostic logs (crashes, errors). No advertising identifiers, no cross-app
          tracking.
        </li>
      </ul>

      <h2 className="mt-6 text-base font-semibold">How we use it</h2>
      <ul className="mt-2 list-disc pl-5 text-muted-foreground space-y-1">
        <li>To run your account, save your progress, and personalise check-ins.</li>
        <li>To send reminders and routine notifications you opt into.</li>
        <li>
          To generate AI summaries and insights (we send relevant context to AI providers
          to produce responses).
        </li>
      </ul>

      <h2 className="mt-6 text-base font-semibold">Sharing</h2>
      <p className="mt-2 text-muted-foreground">
        We use sub-processors strictly to operate the service: cloud hosting and database
        (Supabase / Cloudflare), AI inference (OpenAI, Google, ElevenLabs), and push
        delivery (Apple APNs, Google FCM). We do not sell personal data.
      </p>

      <h2 className="mt-6 text-base font-semibold">Your rights</h2>
      <p className="mt-2 text-muted-foreground">
        You can access, export, or delete your data at any time from Settings → Account,
        or by emailing support@dailyrhythm.me. We respond within 30 days. UK/EU users have
        rights under UK GDPR / GDPR including rectification, restriction, and the right to
        lodge a complaint with a supervisory authority.
      </p>

      <h2 className="mt-6 text-base font-semibold">Retention</h2>
      <p className="mt-2 text-muted-foreground">
        We keep your data while your account is active. Deleting your account permanently
        removes your routine data within 30 days, except where retention is legally
        required.
      </p>

      <h2 className="mt-6 text-base font-semibold">Children</h2>
      <p className="mt-2 text-muted-foreground">
        Daily Rhythm is not directed to children under 13 (or under 16 in the EU). We do
        not knowingly collect data from children.
      </p>

      <h2 className="mt-6 text-base font-semibold">Changes</h2>
      <p className="mt-2 text-muted-foreground">
        We will post material changes here and, where required, notify you in-app.
      </p>
    </div>
  );
}