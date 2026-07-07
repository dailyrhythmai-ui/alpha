import type { HomeRow } from "./snapshot";
import type { JsonValue, Preference, Profile, QuestionPlanItem } from "@/features/onboarding/types";
import type { EditablePreference } from "@/modules/settings/registry";

// re-exported so consumers don't double-import
export type { JsonValue, Preference, Profile, QuestionPlanItem };

export interface HomeSectionContext {
  rowsByKey: Map<string, HomeRow>;
  progressByKey: Map<string, QuestionPlanItem>;
  todaysAnswerByKey: Map<string, JsonValue>;
  preferences: Preference[];
  editableByKey: Map<string, EditablePreference>;
  profile: Profile | null;
  openRow: (row: HomeRow) => void;
  openEdit: (row: HomeRow) => void;
  openProgressLog: (key: string) => void;
  labelForProgress: (key: string) => string | null;
  openWorkLocEdit: () => void;
  openHomeLocEdit: () => void;
  openTransportEdit: () => void;
  openPreferenceEdit: (key: string, label: string) => void;
}
