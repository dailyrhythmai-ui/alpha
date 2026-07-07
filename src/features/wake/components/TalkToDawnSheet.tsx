/**
 * TalkToDawnSheet — schedule the Wake-up agent's daily check-in.
 *
 * Re-uses the agent spine (`agent_routines` row, `routine-trigger` edge fn)
 * with `agent_key='wake_up_agent'`, `routine_key='wake_up_alarm'`,
 * `context='general'`. No new backend.
 *
 * Steps: delivery (channel + on/off) -> phone (if channel needs one) -> time.
 * Topic is fixed to a wake default prompt.
 */
import { useEffect, useState } from "react";
import { Loader2, Phone, MessageSquare, MessageCircle, Smartphone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { GlassSheet, SheetListGroup, SheetListRow, AppButton, AppToggle } from "@/design-system";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { PhoneInput } from "@/components/inputs/PhoneInput";
import { isValidInternationalPhone } from "@/lib/phone";
import {
  listAgentRoutinesFn,
  upsertAgentRoutineFn,
} from "@/server/features/agent/agent.functions";
import {
  getProfileBundle,
  saveProfilePhone,
  getWakeBriefType,
  setWakeBriefType,
} from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import type { AgentChannel, AgentRoutineRow } from "@/server/features/agent/types";

const AGENT_KEY = "wake_up_agent";
const ROUTINE_KEY = "wake_up_alarm";
const DEFAULT_PROMPT = "Morning alarm: log your wake time and start the day.";

const CHANNEL_OPTIONS: { value: AgentChannel; label: string; icon: typeof Phone }[] = [
  { value: "in_app", label: "In-app", icon: Smartphone },
  { value: "sms", label: "SMS", icon: MessageSquare },
  { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { value: "voice", label: "Voice call", icon: Phone },
];

const needsPhone = (c: AgentChannel) => c !== "in_app";

const BRIEF_OPTIONS: { value: string; label: string; description: string }[] = [
  {
    value: "motivational",
    label: "Motivational",
    description: "A short pep-talk to start the day",
  },
];

function formatTime(t: string | null | undefined): string {
  if (!t) return ",";
  const [hStr, mStr] = t.slice(0, 5).split(":");
  const hour = parseInt(hStr, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${mStr} ${ampm}`;
}

type Step = "delivery" | "phone" | "brief" | "time";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  routine: AgentRoutineRow | null;
  onSaved: (routine: AgentRoutineRow | null) => void;
}

export function TalkToDawnSheet({ open, onOpenChange, routine, onSaved }: Props) {
  const [step, setStep] = useState<Step>("delivery");
  const [enabled, setEnabled] = useState(true);
  const [channel, setChannel] = useState<AgentChannel>("in_app");
  const [scheduledTime, setScheduledTime] = useState("09:00");
  const [savedPhone, setSavedPhone] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [briefType, setBriefType] = useState<string>("motivational");
  const [savingBrief, setSavingBrief] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);

  // Re-seed when sheet opens.
  useEffect(() => {
    if (!open) return;
    setStep("delivery");
    if (routine) {
      setEnabled(routine.status === "active");
      setChannel(routine.channel as AgentChannel);
      setScheduledTime((routine.scheduled_time ?? "09:00").slice(0, 5));
    } else {
      setEnabled(true);
      setChannel("in_app");
      setScheduledTime("09:00");
    }
    void (async () => {
      try {
        const bundle = (await callAuthedServerFn(getProfileBundle).catch(() => null)) as {
          profile: { phone_number: string | null } | null;
        } | null;
        const ph = (bundle?.profile?.phone_number ?? "").trim();
        setSavedPhone(ph);
        setPhoneDraft(ph);
        const brief = (await callAuthedServerFn(getWakeBriefType).catch(() => null)) as {
          value: string;
        } | null;
        if (brief?.value) setBriefType(brief.value);
      } catch (err) {
        console.error(err);
      }
    })();
  }, [open, routine]);

  async function persist(
    opts: {
      nextStatus?: "active" | "paused";
      timeOverride?: string;
      channelOverride?: AgentChannel;
    } = {},
  ): Promise<boolean> {
    if (saving) return false;
    const nextStatus = opts.nextStatus ?? "active";
    const ch = opts.channelOverride ?? channel;
    const timeVal = opts.timeOverride ?? scheduledTime;

    if (nextStatus === "active" && needsPhone(ch) && !savedPhone) {
      toast.error("Add your phone number first.");
      setStep("phone");
      return false;
    }

    setSaving(true);
    try {
      const res = (await callAuthedServerFn(upsertAgentRoutineFn, {
        data: {
          agent_key: AGENT_KEY,
          routine_key: ROUTINE_KEY,
          context: "general",
          custom_text: DEFAULT_PROMPT,
          channel: ch,
          scheduled_time: timeVal,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
          status: nextStatus,
          phone_number: needsPhone(ch) ? savedPhone || null : null,
        },
      })) as { routine: AgentRoutineRow };
      onSaved(res.routine);
      toast.success(
        nextStatus === "active"
          ? `dawn will check in at ${formatTime(timeVal)}`
          : "Wake-up check-in paused",
      );
      window.dispatchEvent(new CustomEvent("aria:data-changed"));
      return true;
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save check-in");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function handleDeliverySelect(value: AgentChannel) {
    setChannel(value);
    if (needsPhone(value)) setStep("phone");
    else setStep("brief");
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
      setStep("brief");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save phone number");
    } finally {
      setSavingPhone(false);
    }
  }

  async function handleBriefSelect(value: string) {
    if (savingBrief) return;
    setBriefType(value);
    setSavingBrief(true);
    try {
      await callAuthedServerFn(setWakeBriefType, { data: { value } });
      setStep("time");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save brief preference");
    } finally {
      setSavingBrief(false);
    }
  }

  async function handleTimeSave() {
    const ok = await persist({ nextStatus: "active" });
    if (ok) onOpenChange(false);
  }

  const phoneUnchanged = savedPhone && phoneDraft.trim() === savedPhone;

  return (
    <GlassSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === "delivery"
          ? "How should dawn reach you?"
          : step === "phone"
            ? "What's your phone number?"
            : step === "brief"
              ? "What kind of morning brief?"
              : "What time?"
      }
    >
      {step === "delivery" && (
        <div className="flex flex-col gap-4">
          {routine && (
            <div>
              <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                Status
              </p>
              <SheetListGroup role="group" aria-label="Wake-up check-in status">
                <SheetListRow
                  as="div"
                  label={enabled ? "Daily check-in is on" : "Daily check-in is off"}
                  description={
                    enabled
                      ? "dawn will check in at the scheduled time"
                      : "dawn won't send anything until you switch this on"
                  }
                  rightSlot={
                    <AppToggle
                      checked={enabled}
                      onCheckedChange={async (v) => {
                        const ok = await persist({ nextStatus: v ? "active" : "paused" });
                        if (ok && !v) onOpenChange(false);
                      }}
                      disabled={saving}
                      aria-label="Toggle daily wake check-in"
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
                return (
                  <SheetListRow
                    key={opt.value}
                    label={opt.label}
                    icon={<Icon className="h-4 w-4" />}
                    selected={selected}
                    onClick={() => handleDeliverySelect(opt.value)}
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
              {savedPhone ? "Your phone number" : "What's your phone number?"}
            </p>
            <p className="text-xs text-muted-foreground">
              {savedPhone
                ? "This is the number dawn will use. You can edit it below."
                : `To receive ${channel === "voice" ? "calls" : "messages"} from dawn, select your country and enter your number.`}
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

      {step === "brief" && (
        <div className="flex flex-col gap-4">
          <SheetListGroup role="radiogroup" aria-label="Morning brief type">
            {BRIEF_OPTIONS.map((opt) => (
              <SheetListRow
                key={opt.value}
                label={opt.label}
                description={opt.description}
                icon={<Sparkles className="h-4 w-4" />}
                selected={briefType === opt.value}
                onClick={() => handleBriefSelect(opt.value)}
              />
            ))}
          </SheetListGroup>
          <p className="px-1 text-[11px] text-muted-foreground/70">
            More brief types (news, weather, schedule) coming soon.
          </p>
          <button
            type="button"
            onClick={() => setStep(needsPhone(channel) ? "phone" : "delivery")}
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
            onClick={handleTimeSave}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              `Save check-in at ${formatTime(scheduledTime)}`
            )}
          </AppButton>
        </div>
      )}
    </GlassSheet>
  );
}
