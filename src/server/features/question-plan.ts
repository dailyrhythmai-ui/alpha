import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import type { JsonValue, QuestionPlanItem } from "@/features/onboarding/types";

export interface LoadedQuestionPlan {
  question_set: {
    id: string;
    key: string;
    version: number;
    name: string;
    surface_key: string;
  };
  questions: QuestionPlanItem[];
}

/**
 * Generic plan loader. Loads the active question_set for the given surface_key
 * within the current organisation, including its items, definitions and options.
 *
 * Examples:
 *   loadQuestionPlanBySurface("onboarding")
 *   loadQuestionPlanBySurface("progress_page")
 *
 * Accepts ANY active question_sets.surface_key — future org-created surfaces
 * are not blocked.
 *
 * Returns null if no active set is configured for that surface (caller decides
 * whether absence is an error or simply "feature disabled").
 */
export async function loadQuestionPlanBySurface(
  surfaceKey: string,
): Promise<LoadedQuestionPlan | null> {
  const organisationId = await getCurrentOrganisationId();

  // Pick the highest-version active set for the surface.
  const { data: set, error: setErr } = await supabaseAdmin
    .from("question_sets")
    .select("id, key, version, name, surface_key")
    .eq("organisation_id", organisationId)
    .eq("surface_key", surfaceKey)
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (setErr) {
    throw new Error(`Failed to load question set for surface "${surfaceKey}": ${setErr.message}`);
  }
  if (!set?.id) return null;

  const [{ data: items }, { data: definitions }, { data: options }] = await Promise.all([
    supabaseAdmin
      .from("question_set_items")
      .select("question_id, order_index, required, conditional_logic")
      .eq("question_set_id", set.id)
      .eq("status", "active")
      .order("order_index"),
    supabaseAdmin
      .from("question_definitions")
      .select("id, key, prompt, response_type, metadata, output_mapping")
      .eq("status", "active"),
    supabaseAdmin
      .from("question_options")
      .select("question_id, value, label, order_index, metadata")
      .eq("status", "active")
      .order("order_index"),
  ]);

  if (!items?.length || !definitions?.length) {
    return {
      question_set: {
        id: set.id,
        key: set.key,
        version: set.version,
        name: set.name,
        surface_key: set.surface_key,
      },
      questions: [],
    };
  }

  const byId = new Map(definitions.map((d) => [d.id, d]));
  const optionsByQuestion = new Map<
    string,
    { value: string; label: string; order_index: number; metadata: JsonValue }[]
  >();
  for (const option of options ?? []) {
    optionsByQuestion.set(option.question_id, [
      ...(optionsByQuestion.get(option.question_id) ?? []),
      option as never,
    ]);
  }

  const questions: QuestionPlanItem[] = items.flatMap((item) => {
    const definition = byId.get(item.question_id);
    if (!definition) return [];
    const metadata = {
      ...((definition.metadata as { [key: string]: JsonValue | undefined }) ?? {}),
    };
    if (item.conditional_logic) {
      metadata.visible_when = item.conditional_logic as JsonValue;
    }
    return [
      {
        id: definition.id,
        key: definition.key,
        prompt: definition.prompt,
        response_type: definition.response_type,
        required: item.required,
        order_index: item.order_index,
        metadata,
        output_mapping: (definition.output_mapping as QuestionPlanItem["output_mapping"]) ?? {},
        options: (optionsByQuestion.get(item.question_id) ?? []).map((o) => ({
          value: o.value,
          label: o.label,
        })),
      },
    ];
  });

  return {
    question_set: {
      id: set.id,
      key: set.key,
      version: set.version,
      name: set.name,
      surface_key: set.surface_key,
    },
    questions,
  };
}
