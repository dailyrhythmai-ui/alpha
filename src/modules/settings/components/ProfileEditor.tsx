import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Activity, AlertTriangle, Lock, Scale, Shield, Trash2 } from "lucide-react";
import { GradientOrb, type OrbVariant } from "@/components/GradientOrb";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import { GlassDialog } from "@/design-system";
import {
  saveProfileBundle,
  resetOnboardingStatus,
  deleteAccount,
  deleteAgentData,
} from "@/server/features/profile.functions";
import { saveBodyMetrics } from "@/server/features/profile.functions";
import {
  getActivityStatus,
  type ActivityStatus,
} from "@/server/features/activity-status.functions";
import { compileVisibility } from "@/features/onboarding/visibility";
import { notifyDataChanged } from "@/lib/events";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import type { Preference, Profile, JsonValue, QuestionPlanItem } from "@/features/onboarding";
import {
  buildEditablePreferences,
  groupedPreferences,
  type EditablePreference,
} from "@/modules/settings/registry";
import { EditablePreferenceCard } from "./EditablePreferenceCard";
import { PostcodeLookupSection } from "./PostcodeLookupSection";
import { SaveButton } from "./SaveButton";
import { PhoneInput } from "./PhoneInput";
import { NumberWheel } from "@/components/inputs/NumberWheel";
import { DateWheel } from "@/components/inputs/DateWheel";
import { glassInput } from "@/design-system/glass";
import { cn } from "@/lib/utils";
import { PRO_PLACEHOLDERS, type PlaceholderRow } from "@/modules/settings/proPlaceholders";
import { ProPlaceholderCard } from "./ProPlaceholderCard";
import { SupportHomeCard } from "@/features/support/components/SupportHomeCard";

const accountActions: {
  key: "aria" | "archie";
  label: string;
  description: string;
  orbVariant: OrbVariant;
}[] = [
  {
    key: "aria",
    label: "Delete Aria data",
    description:
      "Clear your home and progress data plus onboarding answers. Your name, email and phone number stay.",
    orbVariant: "default",
  },
  {
    key: "archie",
    label: "Delete Archie data",
    description:
      "Clear your progress and analytics data. Onboarding answers stay.",
    orbVariant: "orange",
  },
];

/**
 * Map registry section names → the canonical UI section labels we want to
 * show (matches the Foundation profile ordering). Sections not listed render
 * after the known ones in their original order.
 */
const SECTION_RENAME: Record<string, string> = {
  "Wake Up": "Wake up",
  Work: "Work",
  Wellness: "Wellness",
  "Wind Down": "Wind down",
  Sleep: "Wind down",
};

const SECTION_ORDER = ["Wake up", "Work", "Wellness", "Wind down"];

/** Registry sections we render elsewhere (Support tab) — exclude from prefs loop. */
const SECTION_EXCLUDE = new Set(["Support Agent"]);

type ProfileDraft = Pick<
  Profile,
  | "first_name"
  | "phone_number"
  | "home_postcode"
  | "home_location"
  | "work_postcode"
  | "work_location"
  | "timezone"
  | "locale"
>;

type ConfirmAction = "aria" | "archie" | "account" | null;

type Gender = "female" | "male" | "non_binary" | "prefer_not_to_say";
const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "non_binary", label: "Non-binary" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

type BodyDraft = {
  height_cm: string;
  weight_kg: string;
  date_of_birth: string;
  gender: Gender | "";
};

function initialBodyDraft(profile: Profile | null): BodyDraft {
  const p = profile as
    | (Profile & {
        height_cm?: number | null;
        weight_kg?: number | null;
        date_of_birth?: string | null;
        gender?: string | null;
      })
    | null;
  return {
    height_cm: p?.height_cm != null ? String(p.height_cm) : "",
    weight_kg: p?.weight_kg != null ? String(p.weight_kg) : "",
    date_of_birth: p?.date_of_birth ?? "",
    gender: ((p?.gender as Gender | null) ?? "") || "",
  };
}

function toNumOrNull(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function answerRecord(items: EditablePreference[], answers: Record<string, JsonValue>) {
  return Object.fromEntries(
    items.map((item) => [item.question_key, answers[item.question_key] ?? item.answer]),
  );
}

function isVisible(
  item: EditablePreference,
  answers: Record<string, JsonValue>,
  items: EditablePreference[],
) {
  return (
    compileVisibility(item.metadata.visible_when ?? item.metadata.conditional_logic)?.(
      answerRecord(items, answers),
    ) ?? true
  );
}

function initialDraft(profile: Profile | null): ProfileDraft {
  return {
    first_name: profile?.first_name ?? "",
    phone_number: profile?.phone_number ?? "",
    home_postcode: profile?.home_postcode ?? "",
    home_location: profile?.home_location ?? "",
    work_postcode: profile?.work_postcode ?? "",
    work_location: profile?.work_location ?? "",
    timezone:
      profile?.timezone ??
      (typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : "Europe/London"),
    locale: profile?.locale ?? (typeof navigator !== "undefined" ? navigator.language : "en-GB"),
  };
}

function normalizeDraft(draft: ProfileDraft) {
  return Object.fromEntries(
    Object.entries(draft).map(([key, value]) => [key, value?.trim() || null]),
  );
}

export function ProfileEditor({
  profile,
  preferences,
  plan,
  onSaved,
}: {
  profile: Profile | null;
  preferences: Preference[];
  plan: QuestionPlanItem[];
  onSaved?: () => Promise<void>;
}) {
  const navigate = useNavigate();
  // NOTE: server fns guarded by requireSupabaseAuth must be invoked via
  // callAuthedServerFn so the user's bearer token is attached. useServerFn
  // does not attach it, which 401s with a raw Response.
  const editable = useMemo(() => buildEditablePreferences(plan, preferences), [plan, preferences]);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(() => initialDraft(profile));
  const [bodyDraft, setBodyDraft] = useState<BodyDraft>(() => initialBodyDraft(profile));
  const [answers, setAnswers] = useState<Record<string, JsonValue>>(() =>
    Object.fromEntries(editable.map((item) => [item.question_key, item.answer])),
  );
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [deleting, setDeleting] = useState(false);
  const [activity, setActivity] = useState<ActivityStatus | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  async function refreshActivity() {
    setActivityLoading(true);
    try {
      const result = await callAuthedServerFn(getActivityStatus);
      if (result) setActivity(result);
    } catch {
      // ignore — accordion shows fallback
    } finally {
      setActivityLoading(false);
    }
  }

  useEffect(() => {
    setProfileDraft(initialDraft(profile));
    setBodyDraft(initialBodyDraft(profile));
    setAnswers(Object.fromEntries(editable.map((item) => [item.question_key, item.answer])));
    setDirtyKeys(new Set());
  }, [profile, editable]);

  const profileDirty =
    JSON.stringify(normalizeDraft(profileDraft)) !==
    JSON.stringify(normalizeDraft(initialDraft(profile)));
  const bodyDirty = JSON.stringify(bodyDraft) !== JSON.stringify(initialBodyDraft(profile));
  const dirty = profileDirty || bodyDirty || dirtyKeys.size > 0;

  function setAnswer(key: string, value: JsonValue) {
    setAnswers((current) => ({ ...current, [key]: value }));
    setDirtyKeys((current) => new Set(current).add(key));
  }

  async function saveAll() {
    setSaving(true);
    try {
      const preferenceRows = editable
        .filter((item) => dirtyKeys.has(item.question_key) && isVisible(item, answers, editable))
        .map((item) => ({
          ...item,
          section: item.section,
          answer: answers[item.question_key] ?? null,
        }));
      const tasks: Promise<unknown>[] = [
        callAuthedServerFn(saveProfileBundle, {
          data: {
            profile: profileDirty ? normalizeDraft(profileDraft) : undefined,
            preferences: preferenceRows,
          },
        }),
      ];
      if (bodyDirty) {
        tasks.push(
          callAuthedServerFn(saveBodyMetrics, {
            data: {
              height_cm: toNumOrNull(bodyDraft.height_cm),
              weight_kg: toNumOrNull(bodyDraft.weight_kg),
              date_of_birth: bodyDraft.date_of_birth || null,
              gender: (bodyDraft.gender || null) as Gender | null,
            },
          }),
        );
      }
      await Promise.all(tasks);
      notifyDataChanged({ source: "profile" });
      setDirtyKeys(new Set());
      await onSaved?.();
      toast.success("Profile saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function resetFlow() {
    await callAuthedServerFn(resetOnboardingStatus);
    notifyDataChanged({ source: "profile" });
    navigate({ to: "/onboarding" });
  }

  async function sendPasswordReset() {
    if (!profile?.email) return toast.error("No email address is available for this account.");
    const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error("Could not send reset email.");
    else toast.success("Password reset email sent");
  }

  async function runConfirmedAction() {
    if (!confirmAction) return;
    setDeleting(true);
    try {
      if (confirmAction === "account") {
        await callAuthedServerFn(deleteAccount);
        await supabase.auth.signOut();
        window.location.assign("/auth");
        return;
      }
      await callAuthedServerFn(deleteAgentData, { data: { agent: confirmAction } });
      notifyDataChanged({ source: confirmAction });
      await onSaved?.();
      toast.success(
        confirmAction === "aria"
          ? "Aria data cleared, home, progress and onboarding answers removed"
          : "Archie data cleared, progress and analytics removed",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not complete that action.");
    } finally {
      setDeleting(false);
      setConfirmAction(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Your profile, single card, single accordion */}
      <section className="glass-card p-5">
        <h2 className="mb-1 text-base font-semibold text-foreground">Your profile</h2>
        <p className="mb-2 text-sm text-muted-foreground">Manage your details and daily routine</p>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="personal" className="border-border/50">
            <AccordionTrigger className="font-medium text-foreground hover:no-underline">
              Personal details
            </AccordionTrigger>
            <AccordionContent className="grid gap-4 pb-4 pt-2">
              <label className="grid gap-2 text-xs font-medium text-muted-foreground">
                First name
                <Input
                  className="h-12 rounded-2xl bg-background/60 text-[15px]"
                  value={profileDraft.first_name ?? ""}
                  onChange={(event) =>
                    setProfileDraft((current) => ({ ...current, first_name: event.target.value }))
                  }
                />
              </label>
              <label className="grid gap-2 text-xs font-medium text-muted-foreground">
                Email
                <Input
                  className="h-12 rounded-2xl bg-muted/50 text-[15px]"
                  value={profile?.email ?? ""}
                  readOnly
                />
              </label>
              <PhoneInput
                value={profileDraft.phone_number}
                onChange={(phone_number) =>
                  setProfileDraft((current) => ({ ...current, phone_number }))
                }
              />
              <label className="grid gap-2 text-xs font-medium text-muted-foreground">
                Date of birth
                <DateWheel
                  value={bodyDraft.date_of_birth || null}
                  onChange={(date_of_birth) =>
                    setBodyDraft((current) => ({ ...current, date_of_birth }))
                  }
                />
              </label>
              <div className="grid gap-2 text-xs font-medium text-muted-foreground">
                Gender
                <div className="grid grid-cols-2 gap-2">
                  {GENDER_OPTIONS.map((opt) => {
                    const active = bodyDraft.gender === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setBodyDraft((current) => ({
                            ...current,
                            gender: active ? "" : opt.value,
                          }))
                        }
                        className={cn(
                          "h-11 rounded-2xl border text-[13px] font-medium transition",
                          active
                            ? "border-primary/60 bg-primary/15 text-foreground"
                            : "border-border/40 bg-background/60 text-muted-foreground hover:bg-primary/5",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="body" className="border-border/50">
            <AccordionTrigger className="font-medium text-foreground hover:no-underline">
              Body metrics
            </AccordionTrigger>
            <AccordionContent className="grid gap-4 pb-4 pt-2">
              <div className="grid grid-cols-2 gap-3">
                <NumberWheel
                  label="Height"
                  suffix=" cm"
                  min={120}
                  max={220}
                  value={toNumOrNull(bodyDraft.height_cm)}
                  onChange={(v) =>
                    setBodyDraft((current) => ({ ...current, height_cm: String(v) }))
                  }
                />
                <NumberWheel
                  label="Weight"
                  suffix=" kg"
                  min={30}
                  max={200}
                  value={toNumOrNull(bodyDraft.weight_kg)}
                  onChange={(v) =>
                    setBodyDraft((current) => ({ ...current, weight_kg: String(v) }))
                  }
                />
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground/80">
                These also power the Body card on your home screen.
              </p>
            </AccordionContent>
          </AccordionItem>

          <div
            aria-hidden
            className="pointer-events-none select-none opacity-70 blur-md"
          >
            <AccordionItem value="locations" className="border-border/50">
              <AccordionTrigger className="font-medium text-foreground hover:no-underline">
                Locations
              </AccordionTrigger>
              <AccordionContent className="grid gap-4 pb-4 pt-2">
                <PostcodeLookupSection
                  label="Home"
                  postcode={profileDraft.home_postcode}
                  location={profileDraft.home_location}
                  onChange={({ postcode, location }) =>
                    setProfileDraft((current) => ({
                      ...current,
                      home_postcode: postcode,
                      home_location: location,
                    }))
                  }
                />
                <PostcodeLookupSection
                  label="Work"
                  postcode={profileDraft.work_postcode}
                  location={profileDraft.work_location}
                  onChange={({ postcode, location }) =>
                    setProfileDraft((current) => ({
                      ...current,
                      work_postcode: postcode,
                      work_location: location,
                    }))
                  }
                />
              </AccordionContent>
            </AccordionItem>
          </div>

          {(() => {
            // Merge raw registry sections into the canonical UI sections.
            const merged = new Map<string, EditablePreference[]>();
            const tail: string[] = [];
            for (const [rawSection, items] of groupedPreferences(editable)) {
              if (SECTION_EXCLUDE.has(rawSection)) continue;
              const visible = items.filter((item) => isVisible(item, answers, editable));
              if (!visible.length) continue;
              const uiSection = SECTION_RENAME[rawSection] ?? rawSection;
              const existing = merged.get(uiSection);
              merged.set(uiSection, existing ? [...existing, ...visible] : visible);
              if (!SECTION_RENAME[rawSection] && !tail.includes(uiSection)) tail.push(uiSection);
            }
            const ordered = [...SECTION_ORDER.filter((name) => merged.has(name)), ...tail];
            return ordered.map((section) => {
              const items = merged.get(section) ?? [];
              const placeholders: PlaceholderRow[] = PRO_PLACEHOLDERS[section] ?? [];
              if (!items.length && !placeholders.length) return null;
              return (
                <AccordionItem key={section} value={section} className="border-border/50">
                  <AccordionTrigger className="font-medium text-foreground hover:no-underline">
                    {section}
                  </AccordionTrigger>
                  <AccordionContent className="grid gap-3 pb-4 pt-2">
                    {items.length > 0 && (
                      <div className="overflow-hidden rounded-2xl border border-border/40 bg-card/40 divide-y divide-border/30">
                        {items.map((item) => (
                          <EditablePreferenceCard
                            key={item.question_key}
                            item={item}
                            value={answers[item.question_key] ?? item.answer}
                            onChange={(value) => setAnswer(item.question_key, value)}
                          />
                        ))}
                      </div>
                    )}
                    {placeholders.map((row) => (
                      <ProPlaceholderCard key={row.key} row={row} />
                    ))}
                  </AccordionContent>
                </AccordionItem>
              );
            });
          })()}

          <AccordionItem value="support" className="border-border/50">
            <AccordionTrigger className="font-medium text-foreground hover:no-underline">
              Support
            </AccordionTrigger>
            <AccordionContent className="grid gap-3 pb-4 pt-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Configure your daily Support, same as the Support card on Home.
              </p>
              <SupportHomeCard />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      <SaveButton dirty={dirty} saving={saving} onClick={saveAll} />

      {/* Account management, single card */}
      <section className="glass-card p-5">
        <h2 className="mb-1 text-base font-semibold text-foreground">Account management</h2>
        <p className="mb-4 text-sm text-muted-foreground">Security and account actions</p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={sendPasswordReset}
            className="flex h-11 w-full items-center justify-start rounded-md border border-border/30 bg-transparent px-4 text-sm font-medium text-foreground transition hover:bg-primary/10"
          >
            Reset password
          </button>
          <button
            type="button"
            onClick={resetFlow}
            className="flex h-11 w-full items-center justify-start rounded-md border border-border/30 bg-transparent px-4 text-sm font-medium text-foreground transition hover:bg-primary/10"
          >
            Reset onboarding
          </button>

          <Separator />

          <div className="flex gap-3">
            {accountActions.map((action) => {
              return (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => setConfirmAction(action.key)}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border/30 bg-transparent px-3 text-sm font-medium text-foreground transition hover:bg-primary/10"
                >
                  <GradientOrb className="h-6 w-6 shrink-0" glow={false} variant={action.orbVariant} />
                  {action.label}
                </button>
              );
            })}
          </div>

          <Separator />

          <button
            type="button"
            onClick={() => setConfirmAction("account")}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-destructive/30 bg-transparent px-4 text-sm font-semibold text-destructive transition hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>

          <Separator />

          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            More
          </p>

          <Accordion
            type="single"
            collapsible
            className="rounded-2xl border border-border/40 bg-background/40"
          >
            <AccordionItem value="privacy" className="border-0 px-3">
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-center gap-2.5 text-[15px] font-medium text-foreground">
                  <Lock className="h-4 w-4 text-primary" />
                  Privacy
                </span>
              </AccordionTrigger>
              <AccordionContent className="grid gap-3 pb-3">
                <div className="grid gap-1">
                  <span className="text-xs font-semibold text-foreground">Voice</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Conversations stream live to our speech provider and are not stored as audio in
                    this app.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">Transcripts</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Raw transcripts are not saved. Only the structured answers you confirm are
                    written to your profile and preferences.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">Assistant data</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    “Delete Aria data” clears your onboarding answers, intake details (home/work
                    locations, body metrics, date of birth, gender, locale) and everything that
                    shows up on your Home, Progress and Analytics pages. Your name, email, phone
                    number and timezone are kept. “Delete Archie data” clears your progress logs,
                    daily metrics, analytics, insights and any record of deleted habits, your
                    onboarding answers are kept.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">Account</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Your profile, preferences and routines stay private to your account and are
                    removed when you delete your account.
                  </span>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <Accordion
            type="single"
            collapsible
            className="rounded-2xl border border-border/40 bg-background/40"
          >
            <AccordionItem value="security" className="border-0 px-3">
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-center gap-2.5 text-[15px] font-medium text-foreground">
                  <Shield className="h-4 w-4 text-primary" />
                  Security
                </span>
              </AccordionTrigger>
              <AccordionContent className="grid gap-3 pb-3">
                <div className="grid gap-1">
                  <span className="text-xs font-semibold text-foreground">Alpha release</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Daily Rhythm is in early alpha, an experimental build, not a finished
                    product. We work to maintain security, but at this stage data leakage is
                    possible and cannot be ruled out. The only personal data we store is your
                    name, phone number and body metrics (height, weight, date of birth,
                    gender), so even in the event of a breach the leaked data should not be
                    harmful. By using the app you accept this risk. Ongoing improvements to
                    security and stability are being made.
                  </span>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <Accordion
            type="single"
            collapsible
            className="rounded-2xl border border-border/40 bg-background/40"
          >
            <AccordionItem value="legal" className="border-0 px-3">
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-center gap-2.5 text-[15px] font-medium text-foreground">
                  <Scale className="h-4 w-4 text-primary" />
                  Legal
                </span>
              </AccordionTrigger>
              <AccordionContent className="grid gap-3 pb-3">
                <div className="grid gap-1">
                  <span className="text-xs font-semibold text-foreground">
                    Deterministic analytics
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Your scores, streaks, averages, good/okay/bad-day strip, sub-tile arrows
                    and the daily Wellness Score are computed by fixed formulas from the
                    answers you log. Same inputs always produce the same numbers.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">
                    AI-generated insights
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Written summaries, weekly reflections and Aria's spoken responses are
                    generated by large language models from your logged data. AI can be wrong,
                    miss context, or invent details, treat insights as prompts for
                    reflection, not facts.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">
                    Not medical advice
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Daily Rhythm is a self-reflection tool. It is not a medical device and
                    does not provide medical, psychological, diagnostic or therapeutic
                    advice. Do not use it to diagnose, treat or manage any health condition.
                    Always consult a qualified clinician for medical decisions. If you are in
                    crisis, contact local emergency services.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">
                    Your responsibility
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    You're responsible for what you act on. Don't change medication, sleep,
                    exercise or treatment plans based on what the app or Aria says.
                  </span>
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">18+ only</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    You must be 18 or older to use Daily Rhythm.
                  </span>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <Accordion
            type="single"
            collapsible
            className="rounded-2xl border border-border/40 bg-background/40"
            onValueChange={(value) => {
              if (value === "activity" && !activity && !activityLoading) refreshActivity();
            }}
          >
            <AccordionItem value="activity" className="border-0 px-3">
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-center gap-2.5 text-[15px] font-medium text-foreground">
                  <Activity className="h-4 w-4 text-primary" />
                  Activity
                </span>
              </AccordionTrigger>
              <AccordionContent className="grid gap-3 pb-3">
                <div className="grid gap-1">
                  <span className="text-xs font-semibold text-foreground">Scheduled jobs</span>
                  {activityLoading && !activity ? (
                    <span className="text-xs leading-relaxed text-muted-foreground">Checking…</span>
                  ) : activity && activity.scheduledJobs.length > 0 ? (
                    <div className="grid gap-1">
                      {activity.scheduledJobs.map((job) => (
                        <span
                          key={job.name}
                          className="text-xs leading-relaxed text-muted-foreground"
                        >
                          {job.name}, {job.schedule}
                          {job.lastRun
                            ? ` · last run ${new Date(job.lastRun).toLocaleString()}`
                            : ""}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      No scheduled background jobs are running yet. Analytics and insights are
                      computed on demand from the data below.
                    </span>
                  )}
                </div>
                <div className="grid gap-1 border-t border-border/30 pt-3">
                  <span className="text-xs font-semibold text-foreground">Your data on record</span>
                  {activityLoading && !activity ? (
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      Loading counts…
                    </span>
                  ) : activity ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-muted/40 px-3 py-2">
                        <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                          Progress logs
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          {activity.counts.progressLogs}
                        </span>
                      </div>
                      <div className="rounded-xl bg-muted/40 px-3 py-2">
                        <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                          Observations
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          {activity.counts.observations}
                        </span>
                      </div>
                      <div className="rounded-xl bg-muted/40 px-3 py-2">
                        <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                          Insights
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          {activity.counts.insights}
                        </span>
                      </div>
                      <div className="rounded-xl bg-muted/40 px-3 py-2">
                        <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                          Feedback
                        </span>
                        <span className="text-sm font-semibold text-foreground">
                          {activity.counts.feedback}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      Open this section to load live counts.
                    </span>
                  )}
                </div>
                {activity && (
                  <div className="flex items-center justify-between border-t border-border/30 pt-3">
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      As of {new Date(activity.generatedAt).toLocaleTimeString()}
                    </span>
                    <button
                      type="button"
                      onClick={refreshActivity}
                      disabled={activityLoading}
                      className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      {activityLoading ? "Refreshing…" : "Refresh"}
                    </button>
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </section>

      <GlassDialog
        open={!!confirmAction}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        icon={<AlertTriangle className="h-5 w-5" />}
        tone="destructive"
        title={
          confirmAction === "account"
            ? "Delete your account?"
            : confirmAction === "aria"
              ? "Delete Aria data?"
              : confirmAction === "archie"
                ? "Delete Archie data?"
                : "Confirm deletion"
        }
        description={
          confirmAction === "account"
            ? "This removes your Daily Rhythm profile, preferences and account access. This cannot be undone."
            : confirmAction === "aria"
              ? "Clears everything on your Home and Progress pages plus your onboarding answers and intake details (locations, body metrics, date of birth, gender, locale). Your name, email and phone number stay. This cannot be undone."
              : confirmAction === "archie"
                ? "Clears everything on your Analytics and Progress pages, progress logs, daily metrics, analytics and insights. Your onboarding answers stay. This cannot be undone."
                : ""
        }
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              disabled={deleting}
              className="glass-btn h-11 flex-1 rounded-xl px-4 text-sm font-semibold text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={runConfirmedAction}
              disabled={deleting}
              className="h-11 flex-1 rounded-xl bg-destructive px-4 text-sm font-semibold text-destructive-foreground transition hover:bg-destructive/90"
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        }
      />
    </div>
  );
}
