import { useState } from "react";
import { Droplet } from "lucide-react";
import { toast } from "sonner";
import { useWellbeingToday } from "../hooks/useWellbeingToday";
import { WellbeingActionCard } from "./WellbeingActionCard";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { logWellbeingEntry } from "@/server/features/wellbeing/log.functions";
import { notifyDataChanged } from "@/lib/events";
import type { HomeRow } from "@/features/home/snapshot";

interface Props {
  row: HomeRow | undefined;
  onSetup?: () => void;
}

export function HydrationCard({ row, onSetup }: Props) {
  const { data } = useWellbeingToday();
  const [busy, setBusy] = useState(false);

  const enabled = row?.hasValue === true;
  const target = data?.profile.waterTargetGlasses ?? 8;
  const logged = data?.today.waterLoggedGlasses ?? 0;
  const pct = target > 0 ? (logged / target) * 100 : 0;

  async function addGlass() {
    if (busy) return;
    setBusy(true);
    try {
      await callAuthedServerFn(logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>, {
        data: { kind: "hydration", amount: 1 },
      });
      notifyDataChanged({ source: "wellbeing", kind: "hydration" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not log glass");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WellbeingActionCard
      label="Hydration"
      value={`${logged} / ${target}`}
      subtitle={enabled ? "glasses today · 250 ml each" : "Off"}
      muted={!enabled}
      progress={pct}
      actionLabel="Glass"
      onAction={addGlass}
      busy={busy}
      actionVariant="soft"
      onCardClick={onSetup}
      accent="blue"
      icon={<Droplet className="h-4 w-4" strokeWidth={2.5} />}
      showRing
      hideProgressBar
    />
  );
}
