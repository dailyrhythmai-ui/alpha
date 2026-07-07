import type { ReactNode } from "react";
import type { HomeRow } from "../snapshot";
import { DashCard } from "@/components/DashCard";
import { StatusSummary } from "./StatusSummary";
import { useRecentStats } from "../hooks/useRecentStats";

interface Props {
  row: HomeRow;
  subtitle?: ReactNode;
  onClick?: () => void;
  /** Override the displayed label without changing the underlying question. */
  labelOverride?: string;
  /** Hide the recent-logs status footer (e.g. "1 log"). */
  hideStatus?: boolean;
  /** @deprecated pencil affordance removed; tap routes to log/edit. */
  onEdit?: () => void;
}

export function HomeRowCard({ row, subtitle, onClick, labelOverride, hideStatus }: Props) {
  const { buckets, total } = useRecentStats(row.progressKey ?? undefined);
  return (
    <DashCard
      label={labelOverride ?? row.label}
      value={row.value}
      muted={row.value === "Not set"}
      subtitle={subtitle}
      onClick={onClick}
      footer={!hideStatus && row.progressKey ? <StatusSummary buckets={buckets} total={total} /> : undefined}
    />
  );
}
