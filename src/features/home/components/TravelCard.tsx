import { Footprints, PersonStanding, Bike, Bus, Train, Car, Ship, Plane } from "lucide-react";
import { DashCard } from "@/components/DashCard";
import { StatusSummary } from "./StatusSummary";
import { useRecentStats } from "../hooks/useRecentStats";

const TRANSPORT_ICONS: Record<string, typeof Footprints> = {
  walking: Footprints,
  running: PersonStanding,
  cycling: Bike,
  bus: Bus,
  train: Train,
  car: Car,
  boat: Ship,
  plane: Plane,
};

interface Props {
  modes?: string[] | null;
  todayLabel?: string | null;
  onClick?: () => void;
  onEditModes?: () => void;
}

export function TravelCard({ modes, todayLabel, onClick, onEditModes }: Props) {
  const hasModes = !!modes?.length;
  const { buckets, total } = useRecentStats(hasModes ? "prg_commute_status" : undefined);

  if (!hasModes) {
    return (
      <DashCard
        label="Travel"
        value="Not set"
        muted
        subtitle="Choose how you get around"
        onClick={onClick}
      />
    );
  }

  const subtitle = (
    <span className="flex items-center gap-1">
      {modes!.map((mode) => {
        const Icon = TRANSPORT_ICONS[mode];
        return Icon ? <Icon key={mode} className="h-3 w-3 text-muted-foreground/70" /> : null;
      })}
    </span>
  );

  return (
    <DashCard
      label="Travel"
      value={todayLabel ? `Today: ${todayLabel}` : "Tap to log"}
      muted={!todayLabel}
      subtitle={subtitle}
      onClick={onClick}
      onEdit={onEditModes}
      footer={<StatusSummary buckets={buckets} total={total} />}
    />
  );
}
