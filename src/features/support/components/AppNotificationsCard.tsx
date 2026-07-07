import { useEffect, useState } from "react";
import { AppToggle } from "@/design-system";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import {
  getAppNotificationPrefs,
  setAppNotificationPrefs,
  type AppNotificationPrefs,
} from "@/lib/app-notifications.functions";
import { NOTIFICATION_AGENTS } from "@/lib/notification-agents";
import { toast } from "sonner";

const INTENSITY: Array<{
  key: AppNotificationPrefs["app_notifications_intensity"];
  label: string;
  hint: string;
}> = [
  { key: "low", label: "Gentle", hint: "Up to 3 notifications a day" },
  { key: "moderate", label: "Balanced", hint: "Up to 6 notifications a day" },
  { key: "high", label: "Active", hint: "Up to 10 notifications a day" },
];

export function AppNotificationsCard() {
  const [prefs, setPrefs] = useState<AppNotificationPrefs | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    callAuthedServerFn(getAppNotificationPrefs).then((p) =>
      setPrefs(p as AppNotificationPrefs),
    );
  }, []);

  const update = async (patch: Record<string, boolean | "low" | "moderate" | "high">) => {
    if (!prefs) return;
    setPrefs({ ...prefs, ...patch } as AppNotificationPrefs);
    setSaving(true);
    try {
      await callAuthedServerFn(setAppNotificationPrefs, { data: patch });
    } catch (err) {
      toast.error("Couldn't save", { description: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
          Smart notifications
        </h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Quick check-ins throughout your day based on what you logged.
        </p>
      </div>

      {!prefs ? (
        <div className="glass-card p-6 text-center text-sm text-muted-foreground">Loading…</div>
      ) : (
        <>
          <section className="glass-card divide-y divide-border/40">
            {NOTIFICATION_AGENTS.map((agent) => (
              <div key={agent.agent_key} className="flex items-center justify-between p-4">
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-foreground">{agent.label}</span>
                  <span className="text-xs text-muted-foreground">{agent.hint}</span>
                </div>
                <AppToggle
                  aria-label={`${agent.label} notifications`}
                  checked={Boolean(prefs[agent.pref_key])}
                  onCheckedChange={(v) => update({ [agent.pref_key]: v })}
                />
              </div>
            ))}
          </section>

          <section className="glass-card p-4">
            <h3 className="text-sm font-medium text-foreground">Intensity</h3>
            <div className="mt-3 flex flex-col gap-2">
              {INTENSITY.map((opt) => {
                const active = prefs.app_notifications_intensity === opt.key;
                return (
                  <button
                    key={opt.key}
                    onClick={() => update({ app_notifications_intensity: opt.key })}
                    className={`flex items-center justify-between rounded-2xl border p-3 text-left transition-colors ${
                      active
                        ? "border-primary/60 bg-primary/15 text-foreground"
                        : "border-border/40 bg-background/40 text-muted-foreground hover:bg-primary/10"
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-foreground">{opt.label}</span>
                      <span className="text-xs text-muted-foreground">{opt.hint}</span>
                    </div>
                    <span
                      className={`h-4 w-4 rounded-full border ${
                        active ? "border-primary bg-primary" : "border-border/60"
                      }`}
                      aria-hidden
                    />
                  </button>
                );
              })}
            </div>
          </section>
          {saving && <p className="text-center text-xs text-muted-foreground">Saving…</p>}
        </>
      )}
    </div>
  );
}