import { SectionHeading } from "@/components/QuestionCard";
import { HomeRowCard } from "../HomeRowCard";
import { MeditationHomeCard } from "@/features/meditation";
import type { HomeSectionContext } from "../../types";

export function EveningSection({ ctx }: { ctx: HomeSectionContext }) {
  const wind = ctx.rowsByKey.get("onb_wind_down_time");
  const sleep = ctx.rowsByKey.get("onb_sleep_time");

  function subtitleFor(progressKey: string | null | undefined) {
    if (!progressKey) return undefined;
    const label = ctx.labelForProgress(progressKey);
    return label ? `Today: ${label}` : "Tap to log today";
  }

  return (
    <section>
      <SectionHeading label="Evening" />
      <div className="grid grid-cols-2 gap-3">
        {wind ? (
          <HomeRowCard
            row={wind}
            labelOverride="Wind down"
            subtitle={subtitleFor(wind.progressKey)}
            onClick={() => ctx.openRow(wind)}
          />
        ) : (
          <div />
        )}
        {sleep ? (
          <HomeRowCard
            row={sleep}
            labelOverride="Sleep"
            subtitle={subtitleFor(sleep.progressKey)}
            onClick={() => ctx.openRow(sleep)}
          />
        ) : (
          <div />
        )}
      </div>
      <div className="mt-3">
        <MeditationHomeCard />
      </div>
    </section>
  );
}
