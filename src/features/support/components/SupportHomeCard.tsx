/**
 * SupportHomeCard — Home-page card for the support agent.
 *
 * Summary view = Foundation-style gradient dash card (time, channel, topic,
 * countdown). Tap → bottom Sheet that walks the user through configuration
 * one step at a time (channel → phone? → time → topic → custom?).
 */
import { useEffect, useMemo, useState } from "react";
import {
  Loader2,
  Phone,
  MessageSquare,
  MessageCircle,
  LifeBuoy,
  Mic,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { GlassSheet, ProgressRing, SheetListGroup, SheetListRow } from "@/design-system";
import { AppButton } from "@/design-system/AppButton";
import { AppToggle } from "@/design-system/AppToggle";
import { glassInput } from "@/design-system/glass";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { PhoneInput } from "@/components/inputs/PhoneInput";
import { isValidInternationalPhone } from "@/lib/phone";
import { ProChip } from "@/features/home/components/PromoCard";
import { NotificationsOffBadge } from "@/components/agents/NotificationsOffBadge";
import { useEntitlements } from "@/hooks/useEntitlements";
import { upsertAgentRoutineFn } from "@/server/features/agent/agent.functions";
import { getProfileBundle, saveProfilePhone } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { todayIsoInZone } from "@/lib/local-date";
import type { AgentChannel, AgentRoutineRow } from "@/server/features/agent/types";
import { useRoutines } from "@/features/support/hooks/useRoutines";
import {
  SUPPORT_CONTEXTS,
  SUPPORT_CONTEXT_META,
  type SupportContext,
} from "@/features/support/supportContexts";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { ProgressCompletionStrip, useTodayProgressCompletion } from "@/features/progress";

const DEFAULT_PROMPT_GENERAL = SUPPORT_CONTEXT_META.general.defaultPrompt;

const CHANNEL_OPTIONS: { value: AgentChannel; label: string; icon: typeof Phone }[] = [
  { value: "sms", label: "SMS", icon: MessageSquare },
  { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { value: "voice", label: "Voice call", icon: Phone },
];

const CHANNEL_LABELS: Record<AgentChannel, string> = {
  in_app: "In-app",
  sms: "SMS",
  whatsapp: "WhatsApp",
  voice: "Voice call",
};

// All Support channels are now outbound and need a phone number; in-app lives
// under Smart Notifications.
const needsPhone = (_c: AgentChannel) => true;

function formatTime(t: string | null | undefined): string {
  if (!t) return ",";
  const [hStr, mStr] = t.slice(0, 5).split(":");
  const hour = parseInt(hStr, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${mStr} ${ampm}`;
}

function GradientDashCard({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-gradient-to-br from-agent-blue-deep via-agent-blue-mid to-[hsl(145,72%,42%)]",
        onClick && "cursor-pointer",
      )}
      onClick={onClick}
    >
      <div className="relative overflow-hidden rounded-2xl p-4 bg-background/10 backdrop-blur-xl">
        <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-baby-blue/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-teal/10 blur-2xl" />
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}

interface SupportHomeCardProps {
  agentKey?: string;
  routineKey?: string;
  agentName?: string;
}

type Step = "delivery" | "phone" | "time" | "topic" | "custom_topic";

export function SupportHomeCard({
  agentKey = "support_agent",
  routineKey = "daily_check_in",
  agentName = "aria",
}: SupportHomeCardProps) {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const { tier } = useEntitlements();
  const isLocked = tier === "free";
  const navigate = useNavigate();
  const completion = useTodayProgressCompletion();
  const allLogDone = completion.total > 0 && completion.done === completion.total;
  const { routines: cachedRoutines, loading: routinesLoading } = useRoutines();
  const routineFromCache =
    cachedRoutines.find((x) => x.agent_key === agentKey && x.routine_key === routineKey) ?? null;
  const [routine, setRoutine] = useState<AgentRoutineRow | null>(routineFromCache);
  const [savedPhone, setSavedPhone] = useState<string>("");
  // Extras (phone, today's log) load in the background — they're not needed
  // to render the gradient card, so we don't gate the UI on them. Only the
  // initial routines fetch (when nothing is cached yet) shows the placeholder.
  const loading = routinesLoading && !routineFromCache;
  const [saving, setSaving] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);

  // Sheet + step machine
  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState<Step>("delivery");

  // Draft fields edited inside the sheet
  const [enabled, setEnabled] = useState(true);
  const [channel, setChannel] = useState<AgentChannel>("sms");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [supportContext, setSupportContext] = useState<SupportContext>("general");
  const [supportCustomText, setSupportCustomText] = useState(DEFAULT_PROMPT_GENERAL);
  const [scheduledTime, setScheduledTime] = useState("09:00");

  // Routines come from the shared `useRoutines()` cache (deduped across all
  // agent home cards). We only fetch the SupportHomeCard-specific extras
  // here: the user's phone number for the channel form, and today's log
  // entry for the completion strip.
  const loadExtras = async () => {
    try {
      const bundle = (await callAuthedServerFn(getProfileBundle).catch(() => null)) as {
        profile: { phone_number: string | null } | null;
      } | null;
      const ph = (bundle?.profile?.phone_number ?? "").trim();
      setSavedPhone(ph);
      setPhoneDraft(ph);
    } catch (err) {
      console.error("loadExtras failed", err);
    }
  };

  // Sync local `routine` + form drafts from the shared cache whenever it
  // updates. Keeping a local copy lets `setRoutine(res.routine)` after a
  // save still feel snappy without waiting for the cache invalidation.
  useEffect(() => {
    setRoutine(routineFromCache);
    if (routineFromCache) {
      setEnabled(routineFromCache.status === "active");
      setChannel(routineFromCache.channel as AgentChannel);
      setSupportContext(routineFromCache.context as SupportContext);
      setSupportCustomText(routineFromCache.custom_text ?? DEFAULT_PROMPT_GENERAL);
      setScheduledTime((routineFromCache.scheduled_time ?? "09:00").slice(0, 5));
    }
  }, [routineFromCache]);

  useEffect(() => {
    if (isLocked) return;
    void loadExtras();
  }, [agentKey, routineKey, isLocked]);

  // Re-load extras when any other surface writes data. (Routines refresh
  // automatically via `useRoutines()`, which listens to the same events.)
  useEffect(() => {
    const handler = () => {
      void loadExtras();
    };
    window.addEventListener("aria:data-changed", handler);
    return () => window.removeEventListener("aria:data-changed", handler);
  }, []);

  // Live countdown
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled || !routine?.scheduled_time) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [enabled, routine?.scheduled_time]);

  const countdown = useMemo(() => {
    if (!enabled || !routine?.scheduled_time || routine.status !== "active") return null;
    const [hh, mm] = routine.scheduled_time.slice(0, 5).split(":").map(Number);
    const next = new Date(now);
    next.setHours(hh, mm, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const diffMs = next.getTime() - now.getTime();
    const totalDay = 24 * 60 * 60 * 1000;
    const progress = Math.max(0, Math.min(1, 1 - diffMs / totalDay));
    const hrs = Math.floor(diffMs / 3_600_000);
    const mins = Math.floor((diffMs % 3_600_000) / 60_000);
    const secs = Math.floor((diffMs % 60_000) / 1_000);
    return { hrs, mins, secs, progress };
  }, [enabled, routine?.scheduled_time, routine?.status, now]);

  function openSheet() {
    // Re-seed draft from current routine before opening
    if (routine) {
      setChannel(routine.channel as AgentChannel);
      setSupportContext(routine.context as SupportContext);
      setSupportCustomText(routine.custom_text ?? DEFAULT_PROMPT_GENERAL);
      setScheduledTime((routine.scheduled_time ?? "09:00").slice(0, 5));
      setEnabled(routine.status === "active");
    }
    setPhoneDraft(savedPhone);
    setStep("delivery");
    setSheetOpen(true);
  }

  async function persist(
    opts: {
      nextStatus?: "active" | "paused";
      contextOverride?: SupportContext;
      customTextOverride?: string;
      timeOverride?: string;
      channelOverride?: AgentChannel;
    } = {},
  ): Promise<boolean> {
    if (saving) return false;
    const nextStatus = opts.nextStatus ?? "active";
    const ch = opts.channelOverride ?? channel;
    const ctx = opts.contextOverride ?? supportContext;
    const customText = opts.customTextOverride ?? supportCustomText;
    const timeVal = opts.timeOverride ?? scheduledTime;

    if (nextStatus === "active" && needsPhone(ch) && !savedPhone) {
      toast.error("Add your phone number first.");
      setStep("phone");
      return false;
    }

    // 5-minute guard
    if (nextStatus === "active") {
      const [th, tm] = timeVal.split(":").map(Number);
      const target = new Date();
      target.setHours(th, tm, 0, 0);
      if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
      const minsUntil = (target.getTime() - Date.now()) / 60_000;
      if (minsUntil < 5 && minsUntil >= 0) {
        toast.error("Please pick a time at least 5 minutes from now");
        setStep("time");
        return false;
      }
    }

    setSaving(true);
    try {
      const res = (await callAuthedServerFn(upsertAgentRoutineFn, {
        data: {
          agent_key: agentKey,
          routine_key: routineKey,
          context: ctx,
          custom_text:
            customText.trim() || SUPPORT_CONTEXT_META[ctx].defaultPrompt || DEFAULT_PROMPT_GENERAL,
          channel: ch,
          scheduled_time: timeVal,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
          status: nextStatus,
        },
      })) as { routine: AgentRoutineRow };
      setRoutine(res.routine);
      setEnabled(res.routine.status === "active");
      toast.success(
        nextStatus === "active" ? `aria will check in at ${formatTime(timeVal)}` : "Support paused",
      );
      window.dispatchEvent(new CustomEvent("aria:data-changed"));
      return true;
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save support setup");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function handleDeliverySelect(value: AgentChannel) {
    setChannel(value);
    if (needsPhone(value)) {
      setStep(savedPhone ? "phone" : "phone");
    } else {
      setStep("time");
    }
  }

  async function handlePhoneSave() {
    if (!isValidInternationalPhone(phoneDraft)) {
      toast.error("Enter a valid phone number, e.g. +447700900000");
      return;
    }
    setSavingPhone(true);
    try {
      const res = (await callAuthedServerFn(saveProfilePhone, {
        data: { phone_number: phoneDraft.trim() },
      })) as { phone_number: string | null };
      const cleaned = (res.phone_number ?? "").trim();
      setSavedPhone(cleaned);
      setPhoneDraft(cleaned);
      toast.success("Phone number saved");
      setStep("time");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save phone number");
    } finally {
      setSavingPhone(false);
    }
  }

  function handleTopicSelect(value: SupportContext) {
    setSupportContext(value);
    if (value === "custom") {
      setSupportCustomText(supportCustomText || "");
      return;
    }
    const seed = SUPPORT_CONTEXT_META[value].defaultPrompt;
    setSupportCustomText(seed);
  }

  async function handleTopicConfirm() {
    if (supportContext === "custom") {
      setStep("custom_topic");
      return;
    }
    const seed = SUPPORT_CONTEXT_META[supportContext].defaultPrompt;
    let toastFired = false;
    try {
      const ok = await persist({
        nextStatus: "active",
        contextOverride: supportContext,
        customTextOverride: seed,
      });
      toastFired = true;
      if (ok) {
        setSheetOpen(false);
      } else {
        toast.error("Could not save, please try again");
      }
    } catch {
      if (!toastFired) toast.error("Could not save, please try again");
    }
  }

  async function handleCustomTopicSave() {
    const ok = await persist({
      nextStatus: "active",
      contextOverride: "custom",
      customTextOverride: supportCustomText,
    });
    if (ok) setSheetOpen(false);
  }

  if (loading) {
    return (
      <GradientDashCard>
        <div className="flex items-center gap-3 text-[11px] text-white/70">
          <Loader2 className="h-4 w-4 animate-spin text-white/80" />
          Loading support…
        </div>
      </GradientDashCard>
    );
  }

  if (enabledAgents === null) return null;
  if (!isAgentEnabled(agentKey)) return null;

  if (isLocked) {
    return (
      <Link to="/subscription" className="block">
        <GradientDashCard>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
                <LifeBuoy className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">Daily support</p>
                <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                  Get {agentName} to check in by SMS, WhatsApp or voice
                </p>
              </div>
            </div>
            <ProChip label="plus" />
          </div>
        </GradientDashCard>
      </Link>
    );
  }

  const hasRoutine = !!routine;
  const isActive = hasRoutine && enabled;
  const isPaused = hasRoutine && !enabled;
  const topicLabel =
    SUPPORT_CONTEXT_META[(routine?.context as SupportContext) ?? supportContext]?.label ??
    "General";
  const channelLabel = CHANNEL_LABELS[(routine?.channel as AgentChannel) ?? channel];

  const phoneUnchanged = savedPhone && phoneDraft.trim() === savedPhone;

  return (
    <>
      <GradientDashCard onClick={openSheet}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
              <LifeBuoy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">Daily support</p>
              {isActive ? (
                <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                  {agentName} · {formatTime(routine?.scheduled_time)} · {channelLabel}
                </p>
              ) : isPaused ? (
                <p className="mt-0.5 text-[11px] leading-snug text-white/50">
                  {agentName} · {formatTime(routine?.scheduled_time)} · {channelLabel}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] leading-snug text-white/70">
                  {agentName} can check in on you during the day
                </p>
              )}
            </div>
          </div>
          {(isActive || isPaused) && (
            <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
              <div className="flex items-center gap-1.5">
                {isPaused && <NotificationsOffBadge />}
                <span
                  className={
                    "rounded-full border border-white/10 bg-white/10 px-2 py-1 text-[10px] font-medium backdrop-blur-sm " +
                    (isPaused ? "text-white/50" : "text-white/85")
                  }
                >
                  {topicLabel}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Today's progress log completion */}
        {!completion.loading && completion.total > 0 && (
          <div className="mt-3">
            <ProgressCompletionStrip
              sections={completion.sections}
              answers={completion.answers}
              onClick={() =>
                navigate({
                  to: "/progress",
                  search: { date: todayIsoInZone(null) },
                })
              }
            />
          </div>
        )}

        {/* Talk to aria pill */}
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 backdrop-blur-sm">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90 backdrop-blur-sm">
            <Mic className="h-3.5 w-3.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-white">Talk to {agentName}</p>
            <p className="truncate text-[10px] text-white/60">
              {isActive
                ? `Daily · ${formatTime(routine?.scheduled_time)} · ${channelLabel}`
                : "Start a check-in any time"}
            </p>
          </div>
          <Link
            to="/agents/$slug"
            params={{ slug: "support" }}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/15 px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/25"
          >
            <Mic className="h-3 w-3" aria-hidden />
            <span className="hidden sm:inline">Talk now</span>
          </Link>
          <button
            type="button"
            aria-label="Edit support check-in"
            onClick={(e) => {
              e.stopPropagation();
              openSheet();
            }}
            className="shrink-0 rounded-full border border-white/15 bg-white/10 p-1 text-white/85 transition-colors hover:bg-white/20"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {allLogDone ? (
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <p className="text-[11px] font-medium text-white/80">All checked in for today ✓</p>
          </div>
        ) : isActive && countdown ? (
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-2">
              <ProgressRing
                value={countdown.progress * 100}
                size={36}
                strokeWidth={3}
                variant="onDark"
              />
              <p className="text-[10px] text-white/60">Next check-in in</p>
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-white">
              {countdown.hrs > 0 && `${countdown.hrs}h `}
              {String(countdown.mins).padStart(2, "0")}m {String(countdown.secs).padStart(2, "0")}s
            </span>
          </div>
        ) : null}
      </GradientDashCard>

      <GlassSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={
          step === "delivery"
            ? `How should ${agentName} reach you?`
            : step === "phone"
              ? "What's your phone number?"
              : step === "time"
                ? "What time?"
                : step === "custom_topic"
                  ? "Anything specific?"
                  : "What kind of check-in?"
        }
      >
        {step === "delivery" && (
          <div className="flex flex-col gap-4">
            {hasRoutine && (
              <div>
                <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                  Status
                </p>
                <SheetListGroup role="group" aria-label="Daily support status">
                  <SheetListRow
                    as="div"
                    label={enabled ? "Daily support is on" : "Daily support is off"}
                    description={
                      enabled
                        ? `${agentName} will check in at the scheduled time`
                        : `${agentName} won't send anything until you switch this on`
                    }
                    rightSlot={
                      <AppToggle
                        checked={enabled}
                        onCheckedChange={async (v) => {
                          const ok = await persist({ nextStatus: v ? "active" : "paused" });
                          if (ok && !v) setSheetOpen(false);
                        }}
                        disabled={saving}
                        aria-label="Toggle daily support"
                      />
                    }
                  />
                </SheetListGroup>
              </div>
            )}
            <div>
              <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                Channel
              </p>
              <SheetListGroup role="radiogroup" aria-label="Channel">
                {CHANNEL_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = channel === opt.value;
                  const comingSoon = opt.value === "whatsapp";
                  return (
                    <SheetListRow
                      key={opt.value}
                      label={opt.label}
                      icon={<Icon className="h-4 w-4" />}
                      selected={selected && !comingSoon}
                      disabled={comingSoon}
                      rightSlot={comingSoon ? <ProChip /> : undefined}
                      onClick={comingSoon ? undefined : () => handleDeliverySelect(opt.value)}
                    />
                  );
                })}
              </SheetListGroup>
            </div>
          </div>
        )}

        {step === "phone" && (
          <div className="flex flex-col gap-4">
            <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="text-sm font-medium text-foreground">
                {savedPhone ? "Your phone number" : `What's your phone number?`}
              </p>
              <p className="text-xs text-muted-foreground">
                {savedPhone
                  ? `This is the number ${agentName} will use. You can edit it below.`
                  : `To receive ${channel === "voice" ? "calls" : "messages"} from ${agentName}, select your country and enter your number.`}
              </p>
              <PhoneInput
                value={phoneDraft || null}
                onChange={(v) => setPhoneDraft(v ?? "")}
                compact
              />
              {phoneDraft && !isValidInternationalPhone(phoneDraft) && (
                <p className="text-[11px] text-destructive">Please enter a valid phone number</p>
              )}
              <p className="text-[10px] italic text-muted-foreground/60">
                This will also save to your profile settings
              </p>
            </div>

            {phoneUnchanged ? (
              <AppButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => setStep("time")}
              >
                Continue with this number
              </AppButton>
            ) : (
              <AppButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={handlePhoneSave}
                disabled={savingPhone || !isValidInternationalPhone(phoneDraft)}
              >
                {savingPhone ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & continue"}
              </AppButton>
            )}
            <button
              type="button"
              onClick={() => setStep("delivery")}
              className="text-center text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              ← Back
            </button>
          </div>
        )}

        {step === "time" && (
          <div className="flex flex-col gap-3">
            <TimeWheel value={scheduledTime} onChange={setScheduledTime} />
            <AppButton
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => setStep("topic")}
            >
              Select {formatTime(scheduledTime)}
            </AppButton>
          </div>
        )}

        {step === "topic" && (
          <div className="flex flex-col gap-2">
            {SUPPORT_CONTEXTS.map((value: SupportContext) => {
              const meta = SUPPORT_CONTEXT_META[value];
              const selected = supportContext === value;
              return (
                <SheetListRow
                  key={value}
                  label={meta.label}
                  description={meta.description}
                  selected={selected}
                  disabled={saving}
                  onClick={() => handleTopicSelect(value)}
                />
              );
            })}
            <AppButton
              variant="primary"
              size="lg"
              className="mt-2 w-full"
              onClick={handleTopicConfirm}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : supportContext === "custom" ? (
                "Continue"
              ) : (
                `Save ${SUPPORT_CONTEXT_META[supportContext].label} setup`
              )}
            </AppButton>
          </div>
        )}

        {step === "custom_topic" && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
              What would you like {agentName} to talk about?
            </p>
            <Textarea
              value={supportCustomText}
              onChange={(e) => setSupportCustomText(e.target.value)}
              placeholder="e.g. check on my anxiety, ask about protein intake…"
              rows={3}
              autoFocus
              className={cn("border-0", glassInput)}
            />
            <p className="text-[10px] text-muted-foreground/60">
              Leave blank if you want {agentName} to decide
            </p>
            <AppButton
              variant="primary"
              size="lg"
              className="w-full"
              onClick={handleCustomTopicSave}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save check-in"}
            </AppButton>
          </div>
        )}
      </GlassSheet>
    </>
  );
}
