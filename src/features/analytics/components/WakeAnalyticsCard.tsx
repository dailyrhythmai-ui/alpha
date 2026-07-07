import { Sun } from "lucide-react";
import type { AnalyticsInsight, AnalyticsResultRow } from "../types";
import type { SectionTrendSummary } from "../curate.section";
import { TimingSectionCard, type TimingDailyRow } from "./TimingSectionCard";

interface Props {
  daily: TimingDailyRow[];
  target: string | null;
  trend: SectionTrendSummary;
  insights: AnalyticsInsight[];
  relationships: AnalyticsResultRow[];
  isExpanded: boolean;
  onToggle: () => void;
  delay?: number;
}

export function WakeAnalyticsCard(props: Props) {
  return (
    <TimingSectionCard
      {...props}
      title="Wake"
      blurb="How closely your mornings matched your plan"
      icon={Sun}
      noun="morning"
    />
  );
}
