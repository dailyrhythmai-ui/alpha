import { useState } from "react";
import { toast } from "sonner";
import { saveProfileBundle, saveRoutine } from "@/server/features/profile.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { notifyDataChanged } from "@/lib/events";
import type { JsonValue, Profile, QuestionPlanItem, Routine } from "@/features/onboarding";
import type { EditablePreference } from "@/modules/settings/registry";
import {
  QuestionField,
  QuestionPopup,
  resolveQuestionKind,
  needsSaveButton as needsSaveForKind,
  type QuestionKind,
} from "@/features/questions";
import { PhoneInput } from "./PhoneInput";
import { PostcodeLookupSection } from "./PostcodeLookupSection";
import { routineFieldToQuestion, routineDraftToPatch } from "@/modules/settings/routineAdapter";

type ProfileFieldKind =
  | { kind: "profile_phone"; field: "phone_number" }
  | {
      kind: "profile_postcode";
      postcodeField: "home_postcode" | "work_postcode";
      locationField: "home_location" | "work_location";
    }
  | { kind: "profile_text"; field: keyof Profile };

type QuestionTargetKind = {
  kind: "question";
  item: EditablePreference;
  question: QuestionPlanItem;
};
type ProfileFieldQuestionKind = {
  kind: "profile_field";
  field: string;
  questionKey: string;
  question: QuestionPlanItem;
};
type RoutineKind = {
  kind: "routine";
  question: QuestionPlanItem;
  routineKey: string;
  agentKey: string | null;
  field: "enabled" | "time" | "delivery" | "channel" | "support" | "custom_text";
  routine: Routine | null;
};

export type QuickEditTarget =
  | ({ label: string } & (
      | ProfileFieldKind
      | QuestionTargetKind
      | ProfileFieldQuestionKind
      | RoutineKind
    ))
  | null;

interface Props {
  target: QuickEditTarget;
  profile: Profile | null;
  onClose: () => void;
  onProfilePatch?: (patch: Partial<Profile>) => void;
  onRoutinePatch?: (patch: Partial<Routine> & { routine_key: string }) => void;
  onPreferencePatch?: (patch: { question_key: string; answer: JsonValue }) => void;
}

function targetToKind(target: NonNullable<QuickEditTarget>): QuestionKind | null {
  if (target.kind === "profile_phone") return "phone";
  if (target.kind === "profile_postcode") return "postcode";
  if (target.kind === "profile_text") return "short_text";
  if (target.kind === "question")
    return resolveQuestionKind({
      response_type: target.item.response_type,
      metadata: target.item.metadata,
    });
  if (target.kind === "profile_field") return resolveQuestionKind(target.question);
  if (target.kind === "routine")
    return routineFieldToQuestion(target.field, target.question?.options ?? []).kind;
  return null;
}

function initialDraftFor(target: NonNullable<QuickEditTarget>, profile: Profile | null): JsonValue {
  if (target.kind === "profile_phone") return (profile?.phone_number ?? "") as JsonValue;
  if (target.kind === "profile_text")
    return ((profile?.[target.field] as string | null) ?? "") as JsonValue;
  if (target.kind === "profile_field") {
    const raw = (profile as unknown as Record<string, JsonValue | undefined>)?.[target.field];
    return (raw ?? "") as JsonValue;
  }
  if (target.kind === "question") return target.item.answer ?? null;
  if (target.kind === "routine") {
    const r = target.routine;
    if (target.field === "enabled") return r?.enabled ?? false;
    if (target.field === "time") return r?.scheduled_time ? r.scheduled_time.slice(0, 5) : "07:00";
    if (target.field === "delivery" || target.field === "channel") return r?.channel ?? "in_app";
    return (r?.custom_text ?? "") as JsonValue;
  }
  return null;
}

export function QuickEditSheet({
  target,
  profile,
  onClose,
  onProfilePatch,
  onRoutinePatch,
  onPreferencePatch,
}: Props) {
  // Postcode is a multi-field draft owned outside QuestionPopup.
  const [postcodeDraft, setPostcodeDraft] = useState<{
    postcode: string | null;
    location: string | null;
  }>({ postcode: null, location: null });

  if (!target) return null;
  const kind = targetToKind(target);
  const initial = target.kind === "profile_postcode" ? null : initialDraftFor(target, profile);

  // Seed postcode draft on every (re)open.
  const seedPostcode = () => {
    if (target.kind === "profile_postcode") {
      setPostcodeDraft({
        postcode: (profile?.[target.postcodeField] as string | null) ?? null,
        location: (profile?.[target.locationField] as string | null) ?? null,
      });
    }
  };

  async function persist(value: JsonValue) {
    if (!target) return;
    if (target.kind === "profile_phone") {
      const v = typeof value === "string" ? value : null;
      await callAuthedServerFn(saveProfileBundle, {
        data: { profile: { phone_number: v } },
      });
      onProfilePatch?.({ phone_number: v });
    } else if (target.kind === "profile_postcode") {
      const patch: Record<string, string | null> = {};
      patch[target.postcodeField] = postcodeDraft.postcode;
      patch[target.locationField] = postcodeDraft.location;
      await callAuthedServerFn(saveProfileBundle, {
        data: { profile: patch },
      });
      onProfilePatch?.(patch as Partial<Profile>);
    } else if (target.kind === "profile_text") {
      const v = typeof value === "string" ? value : null;
      await callAuthedServerFn(saveProfileBundle, {
        data: { profile: { [target.field]: v } as Record<string, string | null> },
      });
      onProfilePatch?.({ [target.field]: v } as Partial<Profile>);
    } else if (target.kind === "profile_field") {
      const raw = typeof value === "string" ? value.trim() : value == null ? "" : String(value);
      const v = raw.length ? raw : null;
      await callAuthedServerFn(saveProfileBundle, {
        data: { profile: { [target.field]: v } as Record<string, string | null> },
      });
      onProfilePatch?.({ [target.field]: v } as Partial<Profile>);
      onPreferencePatch?.({ question_key: target.questionKey, answer: v });
    } else if (target.kind === "question") {
      const item = target.item;
      await callAuthedServerFn(saveProfileBundle, {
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
      onPreferencePatch?.({ question_key: item.question_key, answer: value });
    } else if (target.kind === "routine") {
      const patch = routineDraftToPatch(target.field, value, target.routine);
      await callAuthedServerFn(saveRoutine, {
        data: { routine_key: target.routineKey, agent_key: target.agentKey, ...patch },
      });
      onRoutinePatch?.({
        routine_key: target.routineKey,
        agent_key: target.agentKey ?? null,
        ...patch,
      });
    }
    notifyDataChanged({ source: "profile" });
    toast.success("Saved");
  }

  // Body renderer for bespoke kinds (phone, postcode). For everything else we
  // fall through to QuestionPopup's built-in QuestionField.
  const renderBody =
    target.kind === "profile_phone" || target.kind === "profile_postcode"
      ? ({ draft, setDraft }: { draft: JsonValue; setDraft: (v: JsonValue) => void }) => {
          if (target.kind === "profile_phone") {
            return (
              <PhoneInput
                value={typeof draft === "string" ? draft : ""}
                onChange={(v) => setDraft(v as JsonValue)}
              />
            );
          }
          return (
            <PostcodeLookupSection
              label={target.postcodeField === "home_postcode" ? "Home" : "Work"}
              postcode={postcodeDraft.postcode}
              location={postcodeDraft.location}
              onChange={({ postcode, location }) => setPostcodeDraft({ postcode, location })}
            />
          );
        }
      : undefined;

  // Resolve options for questions / routines / profile_field.
  const options =
    target.kind === "routine"
      ? routineFieldToQuestion(target.field, target.question?.options ?? []).options
      : target.kind === "question"
        ? target.item.options
        : target.kind === "profile_field"
          ? target.question.options
          : undefined;

  return (
    <QuestionPopup
      open={!!target}
      onOpenChange={(o) => {
        if (!o) onClose();
        else seedPostcode();
      }}
      title={target.label}
      kind={kind ?? undefined}
      options={options}
      initialValue={initial}
      body={renderBody}
      forceShowSave={target.kind === "profile_postcode"}
      onSave={async (value) => {
        try {
          await persist(value);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not save.");
          throw err;
        }
      }}
    />
  );
}
