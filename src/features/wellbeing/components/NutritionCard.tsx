import { useState } from "react";
import { Utensils } from "lucide-react";
import { useWellbeingToday } from "../hooks/useWellbeingToday";
import { WellbeingActionCard } from "./WellbeingActionCard";
import { LogMealSheet } from "./LogMealSheet";
import type { HomeRow } from "@/features/home/snapshot";
import { todayIsoInZone } from "@/lib/local-date";

interface Props {
  row: HomeRow | undefined;
  onSetup?: () => void;
}

export function NutritionCard({ row, onSetup }: Props) {
  const { data } = useWellbeingToday();
  const [open, setOpen] = useState(false);

  const enabled = row?.hasValue === true;
  const target = data?.profile.calorieTargetKcal ?? 2000;
  const logged = Math.round(data?.today.foodLoggedKcal ?? 0);
  const pct = target > 0 ? (logged / target) * 100 : 0;

  return (
    <>
      <WellbeingActionCard
        label="Nutrition"
        value={`${logged.toLocaleString()} / ${target.toLocaleString()}`}
        subtitle={enabled ? "kcal today" : "Off"}
        muted={!enabled}
        progress={pct}
        actionLabel="Log meal"
        onAction={() => setOpen(true)}
        actionVariant="soft"
        onCardClick={onSetup}
        accent="emerald"
        icon={<Utensils className="h-4 w-4" strokeWidth={2.5} />}
        showRing
        hideProgressBar
      />
      <LogMealSheet open={open} onOpenChange={setOpen} logDate={todayIsoInZone()} />
    </>
  );
}
