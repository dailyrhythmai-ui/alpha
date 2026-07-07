/**
 * Cumulative wellbeing logging — one server fn the in-card actions
 * (+Glass / +Log meal / +Log activity) call.
 *
 * progress_logs has a unique constraint on (user_id, question_key, log_date)
 * so we read the current value for today and write the new total via upsert.
 * Mirrors submitProgressEntries' shape (question_set, prompt snapshot,
 * field, section) so the wellbeing_daily aggregator and analytics pipeline
 * keep working unchanged.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { loadQuestionPlanBySurface } from "@/server/features/question-plan";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createHash } from "node:crypto";
import {
  todayIsoInZone,
  isValidIanaTimezone,
  parseAtToDate,
  localDateIsoForDate,
} from "@/lib/local-date";
import { SURFACE_KEYS } from "@/server/features/surfaces";
import { throwSupabaseError } from "@/server/features/errors";
import { formatTaggedChunk, mergeFreeText } from "@/server/features/progress.append";
import { kickAnalyticsRefresh } from "@/server/lib/kickAnalyticsRefresh";

const WELLBEING_SURFACE = "wellbeing_page";
const PROGRESS_SURFACE = SURFACE_KEYS.PROGRESS;
const MOOD_QUESTION_KEY = "prg_mood_status";
const REFLECTION_QUESTION_KEY = "prg_reflection_summary";
const MOOD_TAGS_QUESTION_KEY = "prg_mood_tags";

/**
 * Clamp a user-supplied `at` Date to a sane window:
 * never in the future, never older than 14 days. Protects against agent
 * hallucinations and bad client clocks.
 */
function clampToWindow(d: Date): Date {
  const now = Date.now();
  const t = d.getTime();
  if (t > now) return new Date(now);
  const minT = now - 14 * 24 * 60 * 60 * 1000;
  if (t < minT) return new Date(minT);
  return d;
}

const KIND_TO_KEY = {
  hydration: "prg_water_glasses",
  nutrition: "prg_meal_kcal",
  activity: "prg_activity_kcal",
} as const;

const inputSchema = z
  .object({
    kind: z.enum(["hydration", "nutrition", "activity"]),
    op: z.enum(["add", "update", "delete", "set"]).optional(),
    entryId: z.string().trim().min(1).max(80).optional(),
    amount: z.number().finite().min(-50).max(5000).optional(),
    note: z.string().max(500).optional(),
    label: z.string().trim().max(120).optional(),
    at: z.string().trim().min(1).max(40).optional(),
    meta: z.record(z.unknown()).optional(),
    tz: z.string().trim().min(1).max(80).optional(),
  })
  .superRefine((v, ctx) => {
    const op = v.op ?? "add";
    if (op === "add" && (v.amount === undefined || v.amount === null)) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "amount required for add" });
    }
    if (op === "set" && (v.amount === undefined || v.amount === null)) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "amount required for set" });
    }
    if ((op === "update" || op === "delete") && !v.entryId) {
      ctx.addIssue({ code: "custom", path: ["entryId"], message: "entryId required" });
    }
    if (op === "update" && (v.amount === undefined || v.amount === null)) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "amount required for update" });
    }
  });

interface StoredEntry {
  id?: string;
  amount: number;
  note?: string | null;
  label?: string | null;
  meta?: Record<string, unknown> | null;
  at: string;
}

async function resolveZoneFor(userId: string, hint?: string | null): Promise<string> {
  const { data } = await supabaseAdmin
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", userId)
    .maybeSingle();
  const profileTz = data?.timezone as string | null | undefined;
  if (profileTz && isValidIanaTimezone(profileTz)) return profileTz;
  if (hint && isValidIanaTimezone(hint)) return hint;
  return "UTC";
}

export const logWellbeingEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const plan = await loadQuestionPlanBySurface(WELLBEING_SURFACE);
    if (!plan) throw new Error("Wellbeing surface is not enabled.");
    const questionKey = KIND_TO_KEY[data.kind];
    const question = plan.questions.find((q) => q.key === questionKey);
    if (!question) throw new Error(`Wellbeing question ${questionKey} not in active set.`);

    const organisationId = await getCurrentOrganisationId();
    const zone = await resolveZoneFor(userId, data.tz);
    // If the caller supplied `at`, route to that local day (e.g. "last
    // night at 22:00" -> yesterday's row). Otherwise use today.
    const atDate = parseAtToDate(data.at, zone);
    const safeAt = atDate ? clampToWindow(atDate) : new Date();
    const log_date = data.at ? localDateIsoForDate(safeAt, zone) : todayIsoInZone(zone);

    const op = data.op ?? "add";

    // Read current cumulative total + entries for today.
    const { data: existing } = await supabase
      .from("progress_logs")
      .select("answer, metadata, created_at")
      .eq("user_id", userId)
      .eq("question_key", questionKey)
      .eq("log_date", log_date)
      .maybeSingle();

    const prevAnswer = existing?.answer as unknown;
    const prev = typeof prevAnswer === "number" ? prevAnswer : Number(prevAnswer);
    const previous = Number.isFinite(prev) ? prev : 0;

    const prevMetaRaw = (existing?.metadata as Record<string, unknown> | undefined) ?? {};
    const rawEntries: StoredEntry[] = Array.isArray(prevMetaRaw.entries)
      ? (prevMetaRaw.entries as StoredEntry[])
      : [];
    // Backfill: if there's a total but no entries, synthesize a single entry
    // so edit/delete have something to operate on.
    const prevEntries: StoredEntry[] =
      rawEntries.length === 0 && previous > 0
        ? [
            {
              id: randomUUID(),
              amount: previous,
              note: null,
              meta: null,
              at: (existing?.created_at as string | undefined) ?? new Date().toISOString(),
            },
          ]
        : rawEntries.map((e) => (e.id ? e : { ...e, id: randomUUID() }));

    let nextEntries: StoredEntry[];
    if (op === "add") {
      nextEntries = [
        ...prevEntries,
        {
          id: randomUUID(),
          amount: data.amount as number,
          note: data.note ?? null,
          label: data.label ?? null,
          meta: data.meta ?? null,
          at: safeAt.toISOString(),
        },
      ].slice(-50);
    } else if (op === "set") {
      nextEntries = [
        {
          id: randomUUID(),
          amount: data.amount as number,
          note: data.note ?? null,
          label: data.label ?? null,
          meta: data.meta ?? null,
          at: safeAt.toISOString(),
        },
      ];
    } else if (op === "update") {
      const idx = prevEntries.findIndex((e) => e.id === data.entryId);
      if (idx < 0) throw new Error("Entry not found");
      nextEntries = prevEntries.slice();
      nextEntries[idx] = {
        ...nextEntries[idx],
        amount: data.amount as number,
        note: data.note ?? nextEntries[idx].note ?? null,
        label: data.label ?? nextEntries[idx].label ?? null,
        meta: data.meta ?? nextEntries[idx].meta ?? null,
        at: data.at ? safeAt.toISOString() : nextEntries[idx].at,
      };
    } else {
      // delete
      nextEntries = prevEntries.filter((e) => e.id !== data.entryId);
      if (nextEntries.length === prevEntries.length) {
        throw new Error("Entry not found");
      }
    }

    const sumNext = nextEntries.reduce(
      (s, e) => s + (Number.isFinite(e.amount) ? Number(e.amount) : 0),
      0,
    );
    const next = Math.max(0, Math.round(sumNext * 100) / 100);

    const row = {
      user_id: userId,
      organisation_id: organisationId,
      question_set_id: plan.question_set.id,
      question_set_key: plan.question_set.key,
      question_set_version: plan.question_set.version,
      question_definition_id: question.id,
      question_key: question.key,
      question_version: 1,
      question_prompt_snapshot: question.prompt,
      log_date,
      surface_key: WELLBEING_SURFACE,
      section: typeof question.metadata.section === "string" ? question.metadata.section : null,
      field: question.output_mapping.field ?? null,
      response_type: question.response_type,
      answer: next as unknown,
      source: "manual",
      metadata: { ...prevMetaRaw, entries: nextEntries },
    };

    const { error } = await supabase
      .from("progress_logs")
      .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
    if (error) throwSupabaseError(error, "error");

    // Fire-and-forget the canonical analytics pipeline on the edge fn.
    kickAnalyticsRefresh(userId, organisationId);

    return { success: true, total: next, previous, log_date };
  });

/* ----------------------------- mood check-ins ---------------------------- */

const moodCheckinSchema = z.object({
  value: z.enum(["good", "okay", "bad"]),
  at: z.string().trim().min(1).max(40).optional(),
  tz: z.string().trim().min(1).max(80).optional(),
});

/**
 * Quick mood check-in from the Home "How are you now?" card. Each tap
 * upserts today's `prg_mood_status` row (latest value wins) AND appends an
 * entry to `metadata.entries` so the card can show "n check-ins today" and
 * a future timeline can read the full sequence.
 */
export const logMoodCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => moodCheckinSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const plan = await loadQuestionPlanBySurface(PROGRESS_SURFACE);
    if (!plan) throw new Error("Progress surface is not enabled.");
    const question = plan.questions.find((q) => q.key === MOOD_QUESTION_KEY);
    if (!question) throw new Error(`Mood question ${MOOD_QUESTION_KEY} not in active set.`);

    const organisationId = await getCurrentOrganisationId();
    const zone = await resolveZoneFor(userId, data.tz);
    const atDateRaw = parseAtToDate(data.at, zone);
    const safeAt = atDateRaw ? clampToWindow(atDateRaw) : new Date();
    const log_date = data.at ? localDateIsoForDate(safeAt, zone) : todayIsoInZone(zone);

    const { data: existing } = await supabase
      .from("progress_logs")
      .select("answer, metadata")
      .eq("user_id", userId)
      .eq("question_key", MOOD_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();

    const prevMeta = (existing?.metadata as Record<string, unknown> | undefined) ?? {};
    const prevEntries = Array.isArray(prevMeta.entries)
      ? (prevMeta.entries as Array<{ value: string; at: string }>)
      : [];
    const overridden = prevMeta.overridden === true;
    const nextEntries = [...prevEntries, { value: data.value, at: safeAt.toISOString() }].slice(
      -100,
    );

    // Aggregate across check-ins: majority wins; ties → most recent tap.
    function aggregate(entries: Array<{ value: string; at: string }>): "good" | "okay" | "bad" {
      const counts: Record<string, number> = { good: 0, okay: 0, bad: 0 };
      for (const e of entries) if (e.value in counts) counts[e.value] += 1;
      const max = Math.max(counts.good, counts.okay, counts.bad);
      const tied = (["good", "okay", "bad"] as const).filter((k) => counts[k] === max);
      if (tied.length === 1) return tied[0];
      // Tie-break: most recent tap among tied values.
      for (let i = entries.length - 1; i >= 0; i--) {
        const v = entries[i].value as "good" | "okay" | "bad";
        if (tied.includes(v)) return v;
      }
      return "okay";
    }

    // If user already locked the answer on the Progress page, keep it.
    const nextAnswer = overridden
      ? ((existing?.answer as "good" | "okay" | "bad" | null) ?? data.value)
      : aggregate(nextEntries);
    const nextMeta: Record<string, unknown> = {
      ...prevMeta,
      entries: nextEntries,
    };
    if (!overridden) nextMeta.source = "checkins_aggregate";

    const row = {
      user_id: userId,
      organisation_id: organisationId,
      question_set_id: plan.question_set.id,
      question_set_key: plan.question_set.key,
      question_set_version: plan.question_set.version,
      question_definition_id: question.id,
      question_key: question.key,
      question_version: 1,
      question_prompt_snapshot: question.prompt,
      log_date,
      surface_key: "home_mood_now",
      section: typeof question.metadata.section === "string" ? question.metadata.section : null,
      field: question.output_mapping.field ?? null,
      response_type: question.response_type,
      answer: nextAnswer as unknown,
      source: "manual",
      metadata: nextMeta,
    };

    const { error } = await supabase
      .from("progress_logs")
      .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
    if (error) throwSupabaseError(error, "error");

    kickAnalyticsRefresh(userId, organisationId);

    return {
      success: true,
      log_date,
      value: nextAnswer,
      count: nextEntries.length,
    };
  });

/* ---------------------------- mood-tag check-ins ------------------------- */

interface MoodTagEntry {
  tag: string;
  at: string;
}

const moodTagAddSchema = z.object({
  tag: z.string().trim().min(1).max(80),
  at: z.string().trim().min(1).max(40).optional(),
  tz: z.string().trim().min(1).max(80).optional(),
});

const moodTagDeleteSchema = z.object({
  at: z.string().trim().min(1).max(80),
  tz: z.string().trim().min(1).max(80).optional(),
});

async function applyMoodTagEntries(
  supabaseAny: unknown,
  userId: string,
  organisationId: string,
  entries: MoodTagEntry[],
  log_date: string,
  prevMeta: Record<string, unknown>,
) {
  const plan = await loadQuestionPlanBySurface(PROGRESS_SURFACE);
  if (!plan) throw new Error("Progress surface is not enabled.");
  const question = plan.questions.find((q) => q.key === MOOD_TAGS_QUESTION_KEY);
  if (!question) throw new Error(`Mood-tags question ${MOOD_TAGS_QUESTION_KEY} not in active set.`);

  // answer = unique list of tags currently still tapped today
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const e of entries) {
    if (!seen.has(e.tag)) {
      seen.add(e.tag);
      tags.push(e.tag);
    }
  }

  const row = {
    user_id: userId,
    organisation_id: organisationId,
    question_set_id: plan.question_set.id,
    question_set_key: plan.question_set.key,
    question_set_version: plan.question_set.version,
    question_definition_id: question.id,
    question_key: question.key,
    question_version: 1,
    question_prompt_snapshot: question.prompt,
    log_date,
    surface_key: "home_mood_now",
    section: typeof question.metadata.section === "string" ? question.metadata.section : null,
    field: question.output_mapping.field ?? null,
    response_type: question.response_type,
    answer: tags as unknown,
    source: "manual",
    metadata: { ...prevMeta, entries: entries.slice(-200) },
  };

  const supabase = supabaseAny as {
    from: (t: string) => {
      upsert: (
        row: unknown,
        opts: { onConflict: string },
      ) => Promise<{ error: { message: string } | null }>;
    };
  };
  const { error } = await supabase
    .from("progress_logs")
    .upsert(row, { onConflict: "user_id,question_key,log_date" });
  if (error) throwSupabaseError(error, "error");

  kickAnalyticsRefresh(userId, organisationId);

  return { log_date, entries, tags };
}

/**
 * Append one timestamped tap of a mood tag to today's `prg_mood_tags` row.
 * The row's `answer` stays a unique tag list (so existing readers and
 * analytics keep working); per-tap density lives in `metadata.entries`.
 */
export const logMoodTagCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => moodTagAddSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const organisationId = await getCurrentOrganisationId();
    const zone = await resolveZoneFor(userId, data.tz);
    const atDateRaw = parseAtToDate(data.at, zone);
    const safeAt = atDateRaw ? clampToWindow(atDateRaw) : new Date();
    const log_date = data.at ? localDateIsoForDate(safeAt, zone) : todayIsoInZone(zone);

    const { data: existing } = await supabase
      .from("progress_logs")
      .select("metadata")
      .eq("user_id", userId)
      .eq("question_key", MOOD_TAGS_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();
    const prevMeta = (existing?.metadata as Record<string, unknown> | undefined) ?? {};
    const prevEntries: MoodTagEntry[] = Array.isArray(prevMeta.entries)
      ? (prevMeta.entries as MoodTagEntry[]).filter(
          (e) => e && typeof e.tag === "string" && typeof e.at === "string",
        )
      : [];
    const nextEntries: MoodTagEntry[] = [
      ...prevEntries,
      { tag: data.tag, at: safeAt.toISOString() },
    ];
    return applyMoodTagEntries(supabase, userId, organisationId, nextEntries, log_date, prevMeta);
  });

/** Delete one mood-tag tap by its ISO timestamp. */
export const deleteMoodTagEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => moodTagDeleteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const organisationId = await getCurrentOrganisationId();
    const zone = await resolveZoneFor(userId, data.tz);
    const log_date = todayIsoInZone(zone);

    const { data: existing } = await supabase
      .from("progress_logs")
      .select("metadata")
      .eq("user_id", userId)
      .eq("question_key", MOOD_TAGS_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();
    const prevMeta = (existing?.metadata as Record<string, unknown> | undefined) ?? {};
    const prevEntries: MoodTagEntry[] = Array.isArray(prevMeta.entries)
      ? (prevMeta.entries as MoodTagEntry[]).filter(
          (e) => e && typeof e.tag === "string" && typeof e.at === "string",
        )
      : [];
    const nextEntries = prevEntries.filter((e) => e.at !== data.at);
    return applyMoodTagEntries(supabase, userId, organisationId, nextEntries, log_date, prevMeta);
  });

/**
 * Returns today's mood check-in count and current value, for the Home
 * "How are you now?" card.
 */
const getMoodTodaySchema = z.object({
  tz: z.string().trim().min(1).max(80).optional(),
});

export const getMoodToday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => getMoodTodaySchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const zone = await resolveZoneFor(userId, data.tz);
    const log_date = todayIsoInZone(zone);
    const { data: row } = await supabase
      .from("progress_logs")
      .select("answer, metadata")
      .eq("user_id", userId)
      .eq("question_key", MOOD_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();
    const meta = (row?.metadata as Record<string, unknown> | undefined) ?? {};
    const entries = Array.isArray(meta.entries) ? meta.entries : [];
    const answer = row?.answer as unknown;
    const value =
      answer === "good" || answer === "okay" || answer === "bad"
        ? (answer as "good" | "okay" | "bad")
        : null;
    return { log_date, value, count: entries.length };
  });

/**
 * "Add a note" from the Home mood card. Writes/overwrites today's
 * `prg_reflection_summary` row using the same canonical shape the Progress
 * page uses, so the note appears in the reflection question on the Progress
 * page and feeds analytics.
 */
const reflectionNoteSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  tz: z.string().trim().min(1).max(80).optional(),
});

export const logReflectionNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => reflectionNoteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const plan = await loadQuestionPlanBySurface(PROGRESS_SURFACE);
    if (!plan) throw new Error("Progress surface is not enabled.");
    const question = plan.questions.find((q) => q.key === REFLECTION_QUESTION_KEY);
    if (!question) {
      throw new Error(`Reflection question ${REFLECTION_QUESTION_KEY} not in active set.`);
    }

    const organisationId = await getCurrentOrganisationId();
    const zone = await resolveZoneFor(userId, data.tz);
    const log_date = todayIsoInZone(zone);

    // Append-mode: use the canonical `[tag HH:MM] text` writer shared with
    // the voice agents (see supabase/functions/_shared/actions.ts ->
    // append_reflection). UI mood-notes are tagged "me" so the timeline
    // viewer can distinguish them from agent-written chunks.
    const { data: existing } = await supabase
      .from("progress_logs")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", REFLECTION_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();
    const chunk = formatTaggedChunk("manual", data.text, new Date(), "me");
    const combined = mergeFreeText(existing?.answer, chunk);

    const row = {
      user_id: userId,
      organisation_id: organisationId,
      question_set_id: plan.question_set.id,
      question_set_key: plan.question_set.key,
      question_set_version: plan.question_set.version,
      question_definition_id: question.id,
      question_key: question.key,
      question_version: 1,
      question_prompt_snapshot: question.prompt,
      log_date,
      surface_key: PROGRESS_SURFACE,
      section: typeof question.metadata.section === "string" ? question.metadata.section : null,
      field: question.output_mapping.field ?? null,
      response_type: question.response_type,
      answer: combined as unknown,
      source: "manual",
      metadata: {},
    };

    const { error } = await supabase
      .from("progress_logs")
      .upsert(row as never, { onConflict: "user_id,question_key,log_date" });
    if (error) throwSupabaseError(error, "error");

    // Best-effort fast-path: warm the analytics_text_classifications cache so
    // the pipeline finds a cached tone on its very next run instead of
    // waiting for a future refresh. The cache is content-addressed, so the
    // pipeline (which reads the same cache) and this writer can never
    // disagree. Strict 1.5s budget — failure is invisible to the user; the
    // pipeline will still resolve the tone on a later refresh.
    void warmReflectionToneCache(combined).catch((err) =>
      console.error("[reflection-tone] cache warm failed:", err),
    );

    kickAnalyticsRefresh(userId, organisationId);

    return { success: true, log_date };
  });

/* -------------------- reflection-note tone classifier -------------------- */

const REFLECTION_TONE_MODEL = "google/gemini-2.5-flash-lite";
const REFLECTION_TONE_PROMPT_VERSION = 1;

function reflectionToneCacheKey(text: string): string {
  return createHash("sha256").update(text.trim().slice(0, 1000)).digest("hex");
}

/**
 * Best-effort cache warm. Calls the LLM with a 1.5s budget; on success,
 * upserts (text_hash + prompt_version + model) → tone into
 * `analytics_text_classifications`. The analytics pipeline reads from the
 * same cache so this is purely a latency optimisation — the architectural
 * source of truth is the pipeline.
 */
async function warmReflectionToneCache(text: string): Promise<void> {
  const trimmed = text.trim().slice(0, 1000);
  if (!trimmed) return;
  const text_hash = reflectionToneCacheKey(trimmed);

  // Skip if already cached.
  const { data: existing } = await supabaseAdmin
    .from("analytics_text_classifications" as never)
    .select("text_hash")
    .eq("text_hash", text_hash)
    .eq("prompt_version", REFLECTION_TONE_PROMPT_VERSION)
    .eq("model", REFLECTION_TONE_MODEL)
    .maybeSingle();
  if (existing) return;

  let classified: { tone: "good" | "okay" | "bad" | null; confidence: number | null };
  try {
    classified = await Promise.race([
      classifyReflectionToneInternal(trimmed),
      new Promise<{ tone: null; confidence: null }>((resolve) =>
        setTimeout(() => resolve({ tone: null, confidence: null }), 1500),
      ),
    ]);
  } catch (err) {
    console.error("[reflection-tone] classify failed", err);
    return;
  }
  if (!classified.tone) return;

  await supabaseAdmin.from("analytics_text_classifications" as never).upsert(
    {
      text_hash,
      prompt_version: REFLECTION_TONE_PROMPT_VERSION,
      model: REFLECTION_TONE_MODEL,
      classification_key: classified.tone,
      confidence: classified.confidence,
      classified_at: new Date().toISOString(),
    } as never,
    { onConflict: "text_hash,prompt_version,model" },
  );
}

/**
 * Classify a short personal reflection note into one of `good | okay | bad`
 * via Lovable AI Gateway. Mirrors the tool-calling shape used by
 * `classifyFeedbackSentiment` to avoid pulling in @ai-sdk for one call.
 * Returns `tone = null` when LOVABLE_API_KEY is unset or the gateway fails,
 * so the caller can still persist the row.
 */
async function classifyReflectionToneInternal(
  text: string,
): Promise<{ tone: "good" | "okay" | "bad" | null; confidence: number | null }> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { tone: null, confidence: null };
  const trimmed = text.trim().slice(0, 1000);
  if (!trimmed) return { tone: null, confidence: null };

  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [
        {
          role: "system",
          content:
            "You classify a single short personal reflection note into exactly one of: good (positive, calm, proud, grateful, energised), okay (neutral, mixed, tired-but-fine), bad (anxious, low, sad, angry, overwhelmed). Always call the classify_reflection_tone tool exactly once.",
        },
        { role: "user", content: trimmed },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "classify_reflection_tone",
            description: "Return the overall tone of the reflection note.",
            parameters: {
              type: "object",
              properties: {
                tone: { type: "string", enum: ["good", "okay", "bad"] },
                confidence: { type: "number", minimum: 0, maximum: 1 },
              },
              required: ["tone", "confidence"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "classify_reflection_tone" } },
    }),
  });

  if (!resp.ok) {
    if (resp.status === 429) throw new Error("AI rate limit reached. Please retry shortly.");
    if (resp.status === 402)
      throw new Error("AI credits exhausted. Add credits in workspace settings.");
    throw new Error(`AI gateway returned ${resp.status}`);
  }
  const json = (await resp.json()) as {
    choices?: Array<{
      message?: { tool_calls?: Array<{ function?: { arguments?: string } }> };
    }>;
  };
  const argStr = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!argStr) return { tone: null, confidence: null };
  const parsed = JSON.parse(argStr) as { tone?: string; confidence?: number };
  const tone =
    parsed.tone === "good" || parsed.tone === "okay" || parsed.tone === "bad" ? parsed.tone : null;
  const confidence =
    typeof parsed.confidence === "number" && parsed.confidence >= 0 && parsed.confidence <= 1
      ? parsed.confidence
      : null;
  return { tone, confidence };
}

/* -------------------- today's reflection (with tone) --------------------- */

const getReflectionTodaySchema = z.object({
  tz: z.string().trim().min(1).max(80).optional(),
});

export const getReflectionToday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => getReflectionTodaySchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const zone = await resolveZoneFor(userId, data.tz);
    const log_date = todayIsoInZone(zone);
    // Reflection now lives in progress_logs under prg_reflection_summary.
    const { data: row } = await supabase
      .from("progress_logs")
      .select("answer")
      .eq("user_id", userId)
      .eq("question_key", REFLECTION_QUESTION_KEY)
      .eq("log_date", log_date)
      .maybeSingle();
    const text =
      typeof row?.answer === "string"
        ? (row.answer as string)
        : row?.answer != null
          ? String(row.answer)
          : null;

    // Tone is owned by the analytics pipeline. Read from the content-addressed
    // cache so we never re-classify; if no cache hit yet, return tone=null and
    // the UI can render a "classifying…" pill until the next refresh resolves.
    let tone: "good" | "okay" | "bad" | null = null;
    let confidence: number | null = null;
    if (text && text.trim()) {
      const text_hash = reflectionToneCacheKey(text);
      const { data: cached } = await supabaseAdmin
        .from("analytics_text_classifications" as never)
        .select("classification_key, confidence")
        .eq("text_hash", text_hash)
        .eq("prompt_version", REFLECTION_TONE_PROMPT_VERSION)
        .eq("model", REFLECTION_TONE_MODEL)
        .maybeSingle();
      const c = cached as { classification_key?: string; confidence?: number } | null;
      if (
        c?.classification_key === "good" ||
        c?.classification_key === "okay" ||
        c?.classification_key === "bad"
      ) {
        tone = c.classification_key;
        confidence = typeof c.confidence === "number" ? c.confidence : null;
      }
    }
    return { log_date, text, tone, confidence };
  });
