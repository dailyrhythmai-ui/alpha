import { BedDouble } from "lucide-react";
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

export function SleepAnalyticsCard(props: Props) {
  return (
    <TimingSectionCard
      {...props}
      title="Sleep"
      blurb="How closely your bedtime matched your plan"
      icon={BedDouble}
      noun="night"
      earlyThresholdMin={60}
    />
  );
}
