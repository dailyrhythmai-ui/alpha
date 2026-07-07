import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GlassSheet, SheetActions, SheetListRow } from "@/design-system";
import { NumberWheel } from "@/components/inputs/NumberWheel";
import { DateWheel } from "@/components/inputs/DateWheel";
import {
  saveBodyMetrics,
  saveProfileBundle,
} from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged } from "@/lib/events";
import type { Profile, Preference, JsonValue } from "@/features/onboarding";
import type { EditablePreference } from "@/modules/settings/registry";
import { EditablePreferenceCard } from "@/modules/settings/components/EditablePreferenceCard";
import { cn } from "@/lib/utils";

type Gender = "female" | "male" | "non_binary" | "prefer_not_to_say";

const GENDER_LABELS: Record<Gender, string> = {
  female: "Female",
  male: "Male",
  non_binary: "Non-binary",
  prefer_not_to_say: "Prefer not to say",
};

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  profile: Profile | null;
  preferences?: Preference[];
  editableByKey?: Map<string, EditablePreference>;
}

function toNum(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toNumOrNull(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const WELLNESS_KEYS = [
  "onb_hydration_support_enabled",
  "onb_hydration_frequency",
  "onb_hydration_support_type",
  "onb_nutrition_support_enabled",
  "onb_nutrition_support",
  "onb_activity_support_enabled",
  "onb_activity_type",
] as const;

const WELLNESS_GROUPS: { title: string; keys: readonly string[] }[] = [
  {
    title: "Hydration",
    keys: ["onb_hydration_support_enabled", "onb_hydration_frequency", "onb_hydration_support_type"],
  },
  {
    title: "Nutrition",
    keys: ["onb_nutrition_support_enabled", "onb_nutrition_support"],
  },
  {
    title: "Activity",
    keys: ["onb_activity_support_enabled", "onb_activity_type"],
  },
];

export function BodyMetricsSheet({
  open,
  onOpenChange,
  profile,
  preferences,
  editableByKey,
}: Props) {
  const p = profile as
    | (Profile & {
        height_cm?: number | null;
        weight_kg?: number | null;
        date_of_birth?: string | null;
        gender?: Gender | null;
      })
    | null;
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHeight(p?.height_cm != null ? String(p.height_cm) : "");
    setWeight(p?.weight_kg != null ? String(p.weight_kg) : "");
    setDob(p?.date_of_birth ?? "");
    setGender((p?.gender as Gender | null) ?? null);
  }, [open, p?.height_cm, p?.weight_kg, p?.date_of_birth, p?.gender, preferences]);

  // Live answers for each wellness pref so the row hint updates instantly
  // before the bootstrap query refetches. Resets when the sheet opens.
  const [prefAnswers, setPrefAnswers] = useState<Record<string, JsonValue>>({});
  useEffect(() => {
    if (!open) return;
    const next: Record<string, JsonValue> = {};
    for (const key of WELLNESS_KEYS) {
      const item = editableByKey?.get(key);
      if (item) next[key] = item.answer ?? null;
    }
    setPrefAnswers(next);
    if (editableByKey && import.meta.env.DEV) {
      const missing = WELLNESS_KEYS.filter((k) => !editableByKey.get(k));
      if (missing.length > 0) {
        // eslint-disable-next-line no-console
        console.warn("[BodyMetricsSheet] missing wellness keys:", missing);
      }
    }
  }, [open, editableByKey]);

  async function persistPreference(item: EditablePreference, value: JsonValue) {
    try {
      await callAuthedServerFn(saveProfileBundle as unknown as (a?: unknown) => Promise<unknown>, {
        data: {
          preferences: [
            {
              question_key: item.question_key,
              question_order: item.question_order,
              section: item.section,
              question_text: item.question_text,
              answer: value,
              response_type: item.response_type,
              output_field: item.output_field,
              output_target: item.output_target,
              category: item.category,
              routine_key: item.routine_key,
            },
          ],
        },
      });
      notifyDataChanged({ source: "home_body_pref", key: item.question_key });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    }
  }

  async function onSave() {
    setSaving(true);
    try {
      await callAuthedServerFn(saveBodyMetrics as unknown as (a?: unknown) => Promise<unknown>, {
        data: {
          height_cm: toNum(height),
          weight_kg: toNum(weight),
          date_of_birth: dob || null,
          gender,
        },
      });
      notifyDataChanged({ source: "home_body" });
      toast.success("Saved");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <GlassSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Body"
      eyebrow="About you"
      busy={saving}
      footer={
        <SheetActions
          onCancel={() => onOpenChange(false)}
          primaryLabel="Save"
          onPrimary={() => void onSave()}
          busy={saving}
        />
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <NumberWheel
            label="Height (cm)"
            suffix=" cm"
            min={120}
            max={220}
            value={toNumOrNull(height)}
            onChange={(v) => setHeight(String(v))}
          />
          <NumberWheel
            label="Weight (kg)"
            suffix=" kg"
            min={30}
            max={200}
            value={toNumOrNull(weight)}
            onChange={(v) => setWeight(String(v))}
          />
        </div>
        <div className="block">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            Date of birth
          </span>
          <DateWheel value={dob || null} onChange={setDob} />
        </div>
        <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            Gender
          </p>
          <div className="space-y-2">
            {(Object.keys(GENDER_LABELS) as Gender[]).map((g) => (
              <SheetListRow
                key={g}
                label={GENDER_LABELS[g]}
                selected={gender === g}
                showCheck
                onClick={() => setGender(g)}
              />
            ))}
          </div>
        </div>

        {editableByKey ? (
          <div className="space-y-4">
            {WELLNESS_GROUPS.map((group) => {
              const rows = group.keys
                .map((key) => ({ key, item: editableByKey.get(key) }))
                .filter((r) => r.item);
              if (rows.length === 0) return null;
              const enabledKey = group.keys[0];
              const enabledVal = prefAnswers[enabledKey] ?? editableByKey.get(enabledKey)?.answer;
              const disabled = enabledVal === false;
              return (
                <div key={group.title}>
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
                    {group.title}
                  </p>
                  <div className="overflow-hidden rounded-2xl border border-border/30 bg-card/60 divide-y divide-border/30">
                    {rows.map(({ key, item }, idx) => {
                      const value = prefAnswers[key] ?? item!.answer ?? null;
                      const isHeader = idx === 0;
                      return (
                        <div
                          key={key}
                          className={cn(!isHeader && disabled && "pointer-events-none opacity-40")}
                        >
                          <EditablePreferenceCard
                            item={item!}
                            value={value}
                            onChange={(v) => setPrefAnswers((prev) => ({ ...prev, [key]: v }))}
                            onCommit={(v) => {
                              setPrefAnswers((prev) => ({ ...prev, [key]: v }));
                              void persistPreference(item!, v);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </GlassSheet>
  );
}
