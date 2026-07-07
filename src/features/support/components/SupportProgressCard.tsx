/**
 * SupportProgressCard — Progress-section card for the support agent.
 * Drives the setup wizard: Channel → Phone → Topic → Time → Save.
 */
import { useEffect, useMemo, useState } from "react";
import { Bell, Loader2, MessageSquare, Phone } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AppButton } from "@/design-system/AppButton";
import { glassChip, chipIdle, chipSelected, glassInput } from "@/design-system/glass";
import { TimeWheel } from "@/components/inputs/TimeWheel";
import { PhoneInput } from "@/components/inputs/PhoneInput";
import {
  listAgentRoutinesFn,
  upsertAgentRoutineFn,
  dispatchAgentRemindersNowFn,
} from "@/server/features/agent/agent.functions";
import { getProfileBundle } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import type {
  AgentChannel,
  SupportContext,
  AgentRoutineRow,
} from "@/server/features/agent/types";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";
import { SUPPORT_CONTEXT_META } from "@/features/support/supportContexts";

const DEFAULT_PROMPT_GENERAL = "How are you doing today? One word or one line is enough.";

interface SupportProgressCardProps {
  agentKey?: string;
  routineKey?: string;
  agentName?: string;
}

export function SupportProgressCard({
  agentKey = "support_agent",
  routineKey = "daily_check_in",
  agentName = "aria",
}: SupportProgressCardProps) {
  const { enabledAgents, isAgentEnabled } = useEnabledAgents();
  const [routine, setRoutine] = useState<AgentRoutineRow | null>(null);
  const [loading, setLoading] = useState(true);

  const [channel, setChannel] = useState<AgentChannel>("in_app");
  const [phone, setPhone] = useState("");
  const [supportContext, setSupportContext] = useState<SupportContext>("general");
  const [supportCustomText, setSupportCustomText] = useState(DEFAULT_PROMPT_GENERAL);
  const [scheduledTime, setScheduledTime] = useState("09:00");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [res, bundle] = await Promise.all([
        callAuthedServerFn(listAgentRoutinesFn) as Promise<{ routines: AgentRoutineRow[] }>,
        callAuthedServerFn(getProfileBundle).catch(() => null) as Promise<{
          profile: { phone_number: string | null } | null;
        } | null>,
      ]);
      const r =
        (res.routines ?? []).find(
          (x) => x.agent_key === agentKey && x.routine_key === routineKey,
        ) ?? null;
      setRoutine(r);
      setPhone((bundle?.profile?.phone_number ?? "").trim());
      if (r) {
        setChannel(r.channel as AgentChannel);
        setSupportContext(r.context as SupportContext);
        setSupportCustomText(r.custom_text ?? DEFAULT_PROMPT_GENERAL);
        setScheduledTime((r.scheduled_time ?? "09:00").slice(0, 5));
      }
    } catch (err) {
      console.error("listSupportRoutines failed", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [agentKey, routineKey]);

  async function save() {
    if (saving) return;
    if (channel !== "in_app" && !phone.trim()) {
      toast.error("Add your phone number to use this channel.");
      return;
    }
    setSaving(true);
    try {
      const res = (await callAuthedServerFn(upsertAgentRoutineFn, {
        data: {
          agent_key: agentKey,
          routine_key: routineKey,
          context: supportContext,
          custom_text: supportCustomText.trim() || DEFAULT_PROMPT_GENERAL,
          channel,
          scheduled_time: scheduledTime,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
          phone_number: channel !== "in_app" ? phone.trim() || null : null,
        },
      })) as { routine: AgentRoutineRow };
      setRoutine(res.routine);
      setEditing(false);
      toast.success("Support set up");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save support setup");
    } finally {
      setSaving(false);
    }
  }

  async function sendNow() {
    try {
      const res = (await callAuthedServerFn(dispatchAgentRemindersNowFn)) as {
        delivered: number;
      };
      if (res.delivered > 0) {
        toast.success("Support reminder sent");
      } else {
        toast.message("Reminder queued, channel not yet wired.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Could not send reminder");
    }
  }

  const countdown = useMemo(() => {
    if (!routine?.scheduled_time) return null;
    const [hh, mm] = routine.scheduled_time.slice(0, 5).split(":").map(Number);
    const now = new Date();
    const next = new Date(now);
    next.setHours(hh, mm, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const diffMs = next.getTime() - now.getTime();
    const hrs = Math.floor(diffMs / 3_600_000);
    const mins = Math.floor((diffMs % 3_600_000) / 60_000);
    return `${hrs}h ${mins}m`;
  }, [routine?.scheduled_time]);

  if (loading) {
    return (
      <div className="glass-card flex items-center gap-3 p-5 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading support…
      </div>
    );
  }

  // Hide entirely when the agent has been disabled by an admin.
  if (enabledAgents === null) return null;
  if (!isAgentEnabled(agentKey)) return null;

  if (routine && !editing) {
    return (
      <div className="glass-card relative space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Support · {agentName}
              </div>
              <div className="mt-1 text-sm font-semibold leading-snug text-foreground">
                {routine.custom_text ?? DEFAULT_PROMPT_GENERAL}
              </div>
            </div>
          </div>
          <AppButton
            variant="ghost"
            size="sm"
            onClick={() => setEditing(true)}
            className="shrink-0 text-primary"
          >
            Edit
          </AppButton>
        </div>

        <div className="flex flex-wrap gap-2">
          <Pill
            icon={channelIcon(routine.channel as AgentChannel)}
            label={channelLabel(routine.channel as AgentChannel)}
          />
          <Pill icon={Bell} label={`Daily ${(routine.scheduled_time ?? "").slice(0, 5)}`} />
          {countdown && <Pill icon={Bell} label={`in ${countdown}`} />}
        </div>

        <AppButton variant="glass" size="md" onClick={sendNow} className="w-full">
          Send now
        </AppButton>
      </div>
    );
  }

  return (
    <div className="glass-card space-y-5 p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Support · {agentName}
          </div>
          <div className="mt-1 text-sm font-semibold text-foreground">
            Set up your daily support
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            One short prompt a day, on the channel you choose.
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Channel</Label>
        <div className="grid grid-cols-2 gap-2">
          <ChipOption value="in_app" current={channel} onSelect={setChannel} label="In-app" />
          <ChipOption value="sms" current={channel} onSelect={setChannel} label="SMS" />
          <ChipOption value="whatsapp" current={channel} onSelect={setChannel} label="WhatsApp" />
          <ChipOption value="voice" current={channel} onSelect={setChannel} label="Voice call" />
        </div>
      </div>

      {channel !== "in_app" && (
        <div className="space-y-1.5">
          <Label className="text-xs">
            Your phone number (saved to your profile, used by all agents)
          </Label>
          <PhoneInput value={phone || null} onChange={(v) => setPhone(v ?? "")} compact />
        </div>
      )}

      {/* Topic */}
      <div className="space-y-2">
        <Label className="text-xs">Topic</Label>
        <div className="grid grid-cols-3 gap-2">
          <ChipOption
            value="general"
            current={supportContext}
            onSelect={(v) => {
              setSupportContext(v);
              setSupportCustomText(DEFAULT_PROMPT_GENERAL);
            }}
            label="General"
          />
          <ChipOption
            value="custom"
            current={supportContext}
            onSelect={setSupportContext}
            label="Custom"
          />
          <ChipOption
            value="reflection"
            current={supportContext}
            onSelect={(v) => {
              setSupportContext(v);
              setSupportCustomText(SUPPORT_CONTEXT_META.reflection.defaultPrompt);
            }}
            label="Reflection"
          />
        </div>
        {supportContext === "custom" && (
          <Textarea
            value={supportCustomText}
            onChange={(e) => setSupportCustomText(e.target.value)}
            placeholder="What should we ask you each day?"
            rows={2}
            className={cn("border-0", glassInput)}
          />
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Time of day</Label>
        <TimeWheel value={scheduledTime} onChange={setScheduledTime} />
      </div>

      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
        <AppButton
          onClick={save}
          disabled={saving}
          variant="primary"
          size="lg"
          className="w-full sm:flex-1"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : routine ? "Update" : "Save"}
        </AppButton>
        {routine && (
          <AppButton
            variant="secondary"
            size="lg"
            onClick={() => setEditing(false)}
            className="w-full sm:w-auto"
          >
            Cancel
          </AppButton>
        )}
      </div>
    </div>
  );
}

function ChipOption<T extends string>({
  value,
  current,
  onSelect,
  label,
}: {
  value: T;
  current: T;
  onSelect: (v: T) => void;
  label: string;
}) {
  const selected = value === current;
  return (
    <button
      type="button"
      onClick={() => onSelect(value)}
      className={cn(glassChip, "h-11", selected ? chipSelected : chipIdle)}
    >
      {label}
    </button>
  );
}

function Pill({ icon: Icon, label }: { icon: typeof Bell; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 text-[11px] text-foreground/80",
        glassChip,
        chipIdle,
        "h-7",
      )}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

function channelLabel(c: AgentChannel) {
  if (c === "in_app") return "In-app";
  if (c === "sms") return "SMS";
  if (c === "whatsapp") return "WhatsApp";
  return "Voice";
}
function channelIcon(c: AgentChannel) {
  if (c === "voice") return Phone;
  if (c === "in_app") return Bell;
  return MessageSquare;
}
