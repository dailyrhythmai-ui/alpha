import { GlassSheet, SheetSection } from "@/design-system";
import type { WellnessHelpCategory } from "./questionMeta";

interface WellnessHelpSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: WellnessHelpCategory;
  gender?: string | null;
  dietGoal?: string | null;
}

function getRec(category: WellnessHelpCategory, gender: string | null) {
  const isMale = (gender || "male") === "male";
  if (category === "hydration") {
    return {
      title: "Hydration",
      subtitle: isMale ? "Average male (~70kg)" : "Average female (~60kg)",
      mainValue: isMale ? "2.5L" : "2L",
      mainLabel: "per day",
      extra: isMale ? "~10 glasses (250 ml each)" : "~8 glasses (250 ml each)",
      details: [] as { label: string; value: string }[],
    };
  }
  if (category === "food") {
    return {
      title: "Daily nutrition",
      subtitle: isMale ? "Average male (~70kg)" : "Average female (~60kg)",
      mainValue: isMale ? "2,500" : "2,000",
      mainLabel: "kcal / day",
      extra: null as string | null,
      details: isMale
        ? [
            { label: "Carbs", value: "~300g" },
            { label: "Protein", value: "~55g" },
            { label: "Fat", value: "~70g" },
            { label: "Sugar", value: "<30g" },
            { label: "Veg", value: "5+" },
          ]
        : [
            { label: "Carbs", value: "~230g" },
            { label: "Protein", value: "~45g" },
            { label: "Fat", value: "~60g" },
            { label: "Sugar", value: "<24g" },
            { label: "Veg", value: "5+" },
          ],
    };
  }
  return {
    title: "Activity",
    subtitle: isMale ? "Average male" : "Average female",
    mainValue: isMale ? "300–500" : "250–400",
    mainLabel: "active kcal / day",
    extra: null as string | null,
    details: [] as { label: string; value: string }[],
  };
}

export function WellnessHelpSheet({
  open,
  onOpenChange,
  category,
  gender = null,
  dietGoal = null,
}: WellnessHelpSheetProps) {
  const rec = getRec(category, gender);
  const genderLabel = gender || "male";
  const categoryLabel = category === "food" ? "diet" : category;

  return (
    <GlassSheet open={open} onOpenChange={onOpenChange} title={`${rec.title} guide`}>
      <div className="space-y-4">
        <SheetSection eyebrow={rec.subtitle} className="space-y-3">
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-bold text-foreground">{rec.mainValue}</p>
            <p className="text-sm text-muted-foreground">{rec.mainLabel}</p>
            {rec.extra ? (
              <span className="text-sm text-muted-foreground">· {rec.extra}</span>
            ) : null}
          </div>
          {category === "food" && dietGoal ? (
            <SheetSection tone="accent" className="!p-3">
              <p className="text-xs font-medium text-primary">Your goal: {dietGoal}</p>
            </SheetSection>
          ) : null}
          {rec.details.length > 0 ? (
            <div className="grid grid-cols-5 gap-2">
              {rec.details.map((d) => (
                <div
                  key={d.label}
                  className="rounded-xl border border-white/10 bg-white/5 px-1 py-2 text-center"
                >
                  <p className="text-sm font-bold text-foreground">{d.value}</p>
                  <p className="mt-0.5 text-[8px] uppercase tracking-widest text-muted-foreground">
                    {d.label}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </SheetSection>
        <p className="text-[11px] leading-relaxed text-muted-foreground/60">
          These are average values for a {genderLabel} and vary depending on age, weight, height,
          gender, and other factors including medical conditions. This is not medical advice.
        </p>
        <SheetSection tone="accent" className="!p-3">
          <p className="text-xs text-primary/80">
            <span className="font-semibold">Coming soon:</span> aria will personalise your{" "}
            {categoryLabel} based on your profile.
          </p>
        </SheetSection>
      </div>
    </GlassSheet>
  );
}
