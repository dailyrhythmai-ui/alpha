import { useEffect, useState } from "react";
import { Heart, User } from "lucide-react";
import { SectionHeading } from "@/components/QuestionCard";
import { PromoCard } from "../PromoCard";
import type { HomeSectionContext } from "../../types";
import { BodyMetricsSheet } from "./BodyMetricsSheet";
import {
  WellbeingHomeCard,
  HydrationCard,
  NutritionCard,
  ActivityCard,
  MoodNowCard,
} from "@/features/wellbeing";
import { WellbeingActionCard } from "@/features/wellbeing/components/WellbeingActionCard";
import { useEnabledAgents } from "@/modules/agents/useEnabledAgents";

const GOAL_LABEL: Record<string, string> = {
  lose_weight: "Lose",
  stay_active: "Maintain",
  gain_weight: "Gain",
  // Back-compat with the old short-form values that setWellnessGoal still writes.
  lose: "Lose",
  maintain: "Maintain",
  gain: "Gain",
};

function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Healthy";
  if (bmi < 30) return "Overweight";
  return "Obese";
}

export function WellbeingSection({ ctx }: { ctx: HomeSectionContext }) {
  const { isAgentEnabled } = useEnabledAgents();
  const wellbeingAgentEnabled = isAgentEnabled("wellbeing_agent");
  const hydration = ctx.rowsByKey.get("onb_hydration_support_enabled");
  const nutrition = ctx.rowsByKey.get("onb_nutrition_support_enabled");
  const activity = ctx.rowsByKey.get("onb_activity_support_enabled");
  const [bodyOpen, setBodyOpen] = useState(false);

  // Deep-link from the Analytics "Complete profile" prompt: visiting
  // /home#open-body-metrics auto-opens the body metrics sheet.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash === "#open-body-metrics") {
      setBodyOpen(true);
      // Clear hash so a refresh doesn't keep re-opening the sheet.
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const goalPref = ctx.preferences.find((p) => p.question_key === "onb_activity_support")?.answer;
  const currentGoal = typeof goalPref === "string" && GOAL_LABEL[goalPref] ? goalPref : null;

  const profile = ctx.profile as
    | (typeof ctx.profile & { height_cm?: number | null; weight_kg?: number | null })
    | null;
  const heightCm = profile?.height_cm ?? null;
  const weightKg = profile?.weight_kg ?? null;

  const bodyHasValue = !!(heightCm || weightKg || currentGoal);

  const bmi =
    heightCm && weightKg ? Math.round((weightKg / Math.pow(heightCm / 100, 2)) * 10) / 10 : null;

  let bodyValue: string = "Profile";
  if (bmi != null) {
    bodyValue = `BMI ${bmi.toFixed(1)}`;
  } else if (heightCm && !weightKg) {
    bodyValue = "Add weight";
  } else if (weightKg && !heightCm) {
    bodyValue = "Add height";
  } else if (currentGoal) {
    bodyValue = GOAL_LABEL[currentGoal];
  }

  const bodySubtitle = bodyHasValue
    ? [
        heightCm ? `${heightCm}cm` : null,
        weightKg ? `${weightKg}kg` : null,
        currentGoal ? GOAL_LABEL[currentGoal] : null,
        bmi != null ? bmiCategory(bmi) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <section>
      <SectionHeading label="Wellbeing" />
      <div className="grid grid-cols-2 gap-3">
        <WellbeingActionCard
          label="Body"
          value={bodyValue}
          subtitle={bodySubtitle}
          muted={!bodyHasValue}
          actionLabel="Update stats"
          onAction={() => setBodyOpen(true)}
          onCardClick={() => setBodyOpen(true)}
          accent="slate"
          icon={<User className="h-4 w-4" strokeWidth={2.5} />}
          hideProgressBar
          actionVariant="soft"
          subtitleWrap
        />
        <HydrationCard
          row={hydration}
          onSetup={hydration ? () => ctx.openRow(hydration) : undefined}
        />
        <NutritionCard
          row={nutrition}
          onSetup={nutrition ? () => ctx.openRow(nutrition) : undefined}
        />
        <ActivityCard row={activity} onSetup={activity ? () => ctx.openRow(activity) : undefined} />
      </div>

      <div className="mt-3">
        <MoodNowCard variant="home" />
      </div>

      <div className="mt-3">
        {wellbeingAgentEnabled ? (
          <WellbeingHomeCard />
        ) : (
          <PromoCard
            title="Wellbeing coach"
            subtitle="Personalised hydration, nutrition & activity notifications"
            icon={<Heart className="h-4 w-4" />}
            bullets={["Hydration", "Nutrition", "Activity"]}
            accent="orange"
          />
        )}
      </div>

      <BodyMetricsSheet
        open={bodyOpen}
        onOpenChange={setBodyOpen}
        profile={ctx.profile}
        preferences={ctx.preferences}
        editableByKey={ctx.editableByKey}
      />
    </section>
  );
}
