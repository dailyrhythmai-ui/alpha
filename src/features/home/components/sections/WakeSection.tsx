import { SectionHeading } from "@/components/QuestionCard";
import { WakeUpHomeCard } from "@/features/wake";
import { PromoTile } from "@/features/home/components/PromoCard";
import { HomeRowCard } from "../HomeRowCard";
import { Sparkles, Music2 } from "lucide-react";
import type { HomeSectionContext } from "../../types";

export function WakeSection({ ctx }: { ctx: HomeSectionContext }) {
  const wake = ctx.rowsByKey.get("onb_wake_up_time");
  const todayStatus = wake?.progressKey ? ctx.labelForProgress(wake.progressKey) : null;
  return (
    <section>
      <SectionHeading label="Wake Up" />
      <div className="grid grid-cols-2 gap-3 items-start">
        {wake ? (
          <HomeRowCard
            row={wake}
            labelOverride="Wake up"
            subtitle={todayStatus ? `Today: ${todayStatus}` : "Tap to log today"}
            onClick={() => ctx.openRow(wake)}
            hideStatus
          />
        ) : (
          <div />
        )}
        <WakeUpHomeCard />
        <div className="opacity-40 grayscale pointer-events-none">
          <PromoTile
            title="Daily Brief"
            subtitle="Your morning news"
            icon={<Sparkles className="h-3.5 w-3.5" />}
            accent="gold"
          />
        </div>
        <div className="opacity-40 grayscale pointer-events-none">
          <PromoTile
            title="Music"
            subtitle="Focus & unwind"
            icon={<Music2 className="h-3.5 w-3.5" />}
            accent="teal"
          />
        </div>
      </div>
    </section>
  );
}
