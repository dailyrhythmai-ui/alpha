import type { ReactNode } from "react";
import { Route } from "lucide-react";
import { SectionHeading } from "@/components/QuestionCard";
import { PromoCard } from "../PromoCard";
import { WeatherCard } from "../WeatherCard";
import { TravelCard } from "../TravelCard";
import { HomeRowCard } from "../HomeRowCard";
import type { HomeSectionContext } from "../../types";
import type { Preference } from "@/features/onboarding/types";
import { MarqueeText } from "@/design-system";

function transportModes(preferences: Preference[]): string[] | null {
  const pref = preferences.find((p) => p.question_key === "onb_transport_mode");
  return Array.isArray(pref?.answer) ? (pref!.answer as unknown as string[]) : null;
}

export function TransportSection({ ctx }: { ctx: HomeSectionContext }) {
  const work = ctx.rowsByKey.get("onb_work_start_time");
  const modes = transportModes(ctx.preferences);
  const workLoc = ctx.profile?.work_location || ctx.profile?.work_postcode || null;
  const todayWork = ctx.labelForProgress("prg_arrived_work_on_time");
  const workSubtitle: ReactNode = !workLoc ? (
    "Tap to set work location"
  ) : todayWork ? (
    `Today: ${todayWork}`
  ) : (
    <MarqueeText text={`${workLoc} · Tap to log`} />
  );

  return (
    <section>
      <SectionHeading label="Transport" />
      <div className="grid grid-cols-3 gap-3 [&>*]:min-h-[7.25rem]">
        <WeatherCard
          postcode={ctx.profile?.home_postcode ?? null}
          locationName={ctx.profile?.home_location ?? null}
          onSetLocation={ctx.openHomeLocEdit}
          onLogToday={
            ctx.profile?.home_postcode
              ? () => ctx.openProgressLog("prg_outdoor_feeling")
              : undefined
          }
          todayLabel={ctx.labelForProgress("prg_outdoor_feeling")}
        />
        <TravelCard
          modes={modes}
          todayLabel={ctx.labelForProgress("prg_commute_status")}
          onClick={
            modes?.length ? () => ctx.openProgressLog("prg_commute_status") : ctx.openTransportEdit
          }
          onEditModes={modes?.length ? ctx.openTransportEdit : undefined}
        />
        {work ? (
          <HomeRowCard
            row={work}
            labelOverride="Work"
            subtitle={workSubtitle}
            onClick={workLoc ? () => ctx.openRow(work) : ctx.openWorkLocEdit}
          />
        ) : (
          <div />
        )}
      </div>
      <div className="mt-3">
        <PromoCard
          title="Smart commute"
          subtitle="Live transport + weather forecasts woven into your morning"
          icon={<Route className="h-4 w-4" />}
          bullets={["Transport · 08:15 · 37m", "Weather · 9°–18°", "Rain Thu"]}
          accent="blue"
        />
      </div>
    </section>
  );
}
