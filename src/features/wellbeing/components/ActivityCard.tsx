import { useState } from "react";
import { Zap } from "lucide-react";
import { useWellbeingToday } from "../hooks/useWellbeingToday";
import { WellbeingActionCard } from "./WellbeingActionCard";
import { LogActivitySheet } from "./LogActivitySheet";
import type { HomeRow } from "@/features/home/snapshot";
import { todayIsoInZone } from "@/lib/local-date";

interface Props {
  row: HomeRow | undefined;
  onSetup?: () => void;
}

export function ActivityCard({ row, onSetup }: Props) {
  const { data } = useWellbeingToday();
  const [open, setOpen] = useState(false);

  const enabled = row?.hasValue === true;
  const target = data?.profile.activityTargetKcal ?? 400;
  const logged = Math.round(data?.today.activityLoggedKcal ?? 0);
  const pct = target > 0 ? (logged / target) * 100 : 0;

  return (
    <>
      <WellbeingActionCard
        label="Activity"
        value={`${logged.toLocaleString()} / ${target.toLocaleString()}`}
        subtitle={enabled ? "kcal today" : "Off"}
        muted={!enabled}
        progress={pct}
        actionLabel="Log activity"
        onAction={() => setOpen(true)}
        actionVariant="soft"
        onCardClick={onSetup}
        accent="orange"
        icon={<Zap className="h-4 w-4" strokeWidth={2.5} />}
        showRing
        hideProgressBar
      />
      <LogActivitySheet open={open} onOpenChange={setOpen} logDate={todayIsoInZone()} />
    </>
  );
}
