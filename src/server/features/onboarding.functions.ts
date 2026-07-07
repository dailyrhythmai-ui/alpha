import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { compileVisibility } from "@/features/onboarding/visibility";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { loadQuestionPlanBySurface } from "@/server/features/question-plan";
import { SURFACE_KEYS } from "@/server/features/surfaces";
import { upsertAgentRoutineSeeds } from "@/server/features/agent/helpers.server";
import type { JsonValue, QuestionPlanItem } from "@/features/onboarding/types";
import { throwSupabaseError } from "@/server/features/errors";
import { normalizePhone } from "@/lib/phone";

const responseSchema = z.object({ question_key: z.string(), value: z.unknown() });
const submitSchema = z.object({
  responses: z.array(responseSchema),
  source: z.enum(["manual", "voice"]),
});

const QUESTION_SET_KEY = "onboarding_core_v1";
const QUESTION_SET_VERSION = 1;

// Recognised columns on user_profiles that the onboarding profile upsert
// knows how to write. Any question targeted at user_profiles whose `field`
// is NOT in this set falls through to user_preferences instead of being
// silently dropped (see routing branch below).
const PROFILE_FIELDS = new Set(["first_name", "email", "timezone", "phone_number"]);

function toJson(value: unknown): JsonValue {
  if (value === undefined) return null;
  return value as JsonValue;
}

async function loadOnboardingPlan(): Promise<QuestionPlanItem[]> {
  // Returns [] when no active onboarding question set is seeded for this org.
  // This is a valid state for a fresh tenant — they will define their own
  // questions in admin. Consumers must handle an empty plan (skip onboarding).
  const plan = await loadQuestionPlanBySurface(SURFACE_KEYS.ONBOARDING);
  if (!plan || !plan.questions.length) return [];
  return plan.questions;
}

export const getOnboardingPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({
    question_set: {
      key: QUESTION_SET_KEY,
      version: QUESTION_SET_VERSION,
      name: "Onboarding Core v1",
    },
    questions: await loadOnboardingPlan(),
  }));

export const getOnboardingStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_profiles")
      .select("onboarding_completed")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { completed: !!data?.onboarding_completed };
  });

export const submitOnboardingResponses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => submitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const plan = await loadOnboardingPlan();
    const organisationId = await getCurrentOrganisationId();
    const byKey = new Map<string, QuestionPlanItem>(plan.map((q) => [q.key, q]));
    const answers = new Map(data.responses.map((r) => [r.question_key, r.value]));
    const answerRecord = Object.fromEntries(answers);
    const firstName = answers.get("onb_first_name");
    const email = typeof context.claims.email === "string" ? context.claims.email : null;

    let phoneToSaveToProfile: string | null = null;
    for (const r of data.responses) {
      const q = byKey.get(r.question_key);
      if (!q) continue;
      const isPhoneField =
        q.output_mapping.field === "phone_number" ||
        (q.output_mapping.target === "user_profiles" && q.output_mapping.field === "phone_number");
      if (isPhoneField && typeof r.value === "string") {
        // normalizePhone strips leading 0s, prepends +44 default, and
        // throws on garbage so we never persist e.g. "07700900000".
        phoneToSaveToProfile = normalizePhone(r.value);
      }
    }

    const profileUpsert: Record<string, unknown> = {
      user_id: context.userId,
      email,
      first_name: typeof firstName === "string" ? firstName : null,
      timezone:
        typeof answers.get("onb_timezone") === "string"
          ? String(answers.get("onb_timezone"))
          : null,
      locale: null,
      onboarding_completed: true,
      onboarding_completed_at: new Date().toISOString(),
    };
    if (phoneToSaveToProfile) profileUpsert.phone_number = phoneToSaveToProfile;

    const { error: profileError } = await context.supabase
      .from("user_profiles")
      .upsert(profileUpsert as never, { onConflict: "user_id" });
    if (profileError) throwSupabaseError(profileError, "profileError");

    type PrefRow = {
      user_id: string;
      organisation_id: string;
      question_key: string;
      question_order: number;
      section: string;
      question_text: string;
      answer: JsonValue;
      source: string;
      response_type: string;
      output_field: string | null;
      output_target: string | null;
      category: string | null;
      routine_key: string | null;
    };
    const prefRows: PrefRow[] = [];
    const routineMap = new Map<
      string,
      {
        enabled?: boolean;
        scheduled_time?: string | null;
        channel?: string;
        context?: string | null;
        custom_text?: string | null;
        agent_key?: string | null;
      }
    >();

    for (const response of data.responses) {
      const q = byKey.get(response.question_key);
      if (!q) continue;
      const visible =
        compileVisibility(q.metadata?.visible_when ?? q.metadata?.conditional_logic)?.(
          answerRecord,
        ) ?? true;
      if (!visible) continue;
      if (q.output_mapping.target === "user_profiles") {
        const field = q.output_mapping.field;
        if (field && PROFILE_FIELDS.has(field)) continue; // handled by profile upsert above
        // Fallback: unrecognised profile field → save to user_preferences so
        // we never silently drop an answer. Warn so admins notice the drift.
        console.warn(
          `[onboarding] unrecognised user_profiles field '${field ?? "<none>"}' for question '${q.key}', saved to user_preferences`,
        );
        // fall through to the user_preferences push below
      }

      // Agent-spine source-of-truth rule: any answer that carries an agent
      // routine field must land in `agent_routines` and never in
      // `user_preferences`, regardless of how the question's output_target was
      // originally seeded. `agent_routines` is the single live source of
      // truth for context / custom_text / channel /
      // scheduled_time. `user_preferences` is not read for support after
      // onboarding, so writing there only creates stale snapshots.
      const routineField = q.output_mapping.field;
      const isRoutineShaped =
        routineField === "context" ||
        routineField === "custom_text" ||
        q.output_mapping.target === "agent_routines";

      if (isRoutineShaped) {
        const key =
          q.output_mapping.routine_key ?? (q.output_mapping.agent_key ? "support_agent" : null);
        if (!key) continue;
        const entry = routineMap.get(key) ?? {};
        const field = q.output_mapping.field;
        const v = response.value;
        if (field === "enabled") entry.enabled = v === true || v === "true";
        else if (field === "time" || field === "scheduled_time")
          entry.scheduled_time = typeof v === "string" && v.trim() ? v : null;
        else if (field === "delivery" || field === "channel")
          entry.channel = typeof v === "string" && v.trim() ? v : "in_app";
        else if (field === "context") {
          entry.context = typeof v === "string" && v.trim() ? v : null;
        } else if (field === "custom_text") {
          entry.custom_text = typeof v === "string" && v.trim() ? v.trim() : null;
        }
        if (q.output_mapping.agent_key) entry.agent_key = q.output_mapping.agent_key;
        routineMap.set(key, entry);
        continue;
      }

      const answerJson = toJson(response.value);
      if (
        answerJson === null ||
        answerJson === undefined ||
        (typeof answerJson === "string" && answerJson.trim() === "") ||
        (Array.isArray(answerJson) && answerJson.length === 0) ||
        (typeof answerJson === "object" &&
          !Array.isArray(answerJson) &&
          Object.keys(answerJson as object).length === 0)
      ) {
        continue;
      }
      prefRows.push({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: q.key,
        question_order: q.order_index,
        section: String(q.metadata.section ?? "About you"),
        question_text: q.prompt,
        answer: answerJson,
        source: data.source,
        response_type: q.response_type,
        output_field: q.output_mapping.field ?? null,
        output_target: q.output_mapping.target ?? null,
        category: q.output_mapping.category ?? null,
        routine_key: q.output_mapping.routine_key ?? null,
      });
    }

    if (prefRows.length) {
      const { error } = await context.supabase
        .from("user_preferences")
        .upsert(prefRows, { onConflict: "user_id,question_key" });
      if (error) throwSupabaseError(error, "error");
    }

    // Mirror onb_app_notifications → app_notifications_* prefs the notification
    // planner reads. Yes ⇒ both pillars on + moderate intensity (only if not
    // already set). No ⇒ both pillars off, intensity left alone.
    const appNotifAnswer = answers.get("onb_app_notifications");
    if (appNotifAnswer === true || appNotifAnswer === false) {
      const wantsOn = appNotifAnswer === true;
      const { NOTIFICATION_AGENTS } = await import("@/lib/notification-agents");
      const mirrorRows: Array<{
        user_id: string;
        organisation_id: string;
        question_key: string;
        question_order: number;
        section: string;
        question_text: string;
        answer: JsonValue;
        source: string;
        response_type: string;
      }> = NOTIFICATION_AGENTS.map((agent, i) => ({
        user_id: context.userId,
        organisation_id: organisationId,
        question_key: agent.pref_key,
        question_order: 9000 + i,
        section: "notifications",
        question_text: `${agent.label} notifications enabled`,
        answer: wantsOn as JsonValue,
        source: data.source,
        response_type: "boolean",
      }));
      if (wantsOn) {
        mirrorRows.push({
          user_id: context.userId,
          organisation_id: organisationId,
          question_key: "app_notifications_intensity",
          question_order: 9000 + mirrorRows.length,
          section: "notifications",
          question_text: "Notification intensity",
          answer: "moderate" as JsonValue,
          source: data.source,
          response_type: "single_choice",
        });
      }
      const { error: mirrorErr } = await context.supabase
        .from("user_preferences")
        .upsert(mirrorRows, { onConflict: "user_id,question_key" });
      if (mirrorErr) throwSupabaseError(mirrorErr, "mirrorErr");
    }

    if (routineMap.size) {
      const needsPhone = Array.from(routineMap.values()).some(
        (e) => e.channel && ["sms", "whatsapp", "voice"].includes(e.channel),
      );
      if (needsPhone) {
        let profilePhone = phoneToSaveToProfile;
        if (!profilePhone) {
          const { data: prof } = await context.supabase
            .from("user_profiles")
            .select("phone_number")
            .eq("user_id", context.userId)
            .maybeSingle();
          profilePhone = (prof?.phone_number ?? "").trim() || null;
        }
        if (!profilePhone) throw new Error("phone_required_for_channel");
      }
      await upsertAgentRoutineSeeds(
        { client: context.supabase, userId: context.userId, organisationId },
        Array.from(routineMap.entries()).map(([routine_key, entry]) => ({
          routine_key,
          agent_key: entry.agent_key ?? null,
          enabled: entry.enabled,
          scheduled_time: entry.scheduled_time ?? null,
          channel: entry.channel ?? null,
          context: entry.context ?? null,
          custom_text: entry.custom_text ?? null,
        })),
      );
    }

    await context.supabase.from("audit_log").insert({
      user_id: context.userId,
      event_type: "onboarding_completed",
      payload: { source: data.source, count: prefRows.length, routines: routineMap.size },
    });
    return { success: true };
  });
