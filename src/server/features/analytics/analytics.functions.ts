import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCurrentOrganisationId } from "@/server/features/organisation";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  shiftIsoDate,
  todayIsoInZone,
  isValidIanaTimezone,
  weekStartIso,
} from "@/lib/local-date";
import { throwSupabaseError } from "@/server/features/errors";

async function resolveZoneFor(userId: string, hint?: string | null): Promise<string> {
  const { data } = await supabaseAdmin
    .from("user_profiles")
    .select("timezone")
    .eq("user_id", userId)
    .maybeSingle();
  const profileTz = (data as { timezone?: string | null } | null)?.timezone ?? null;
  if (profileTz && isValidIanaTimezone(profileTz)) return profileTz;
  if (hint && isValidIanaTimezone(hint)) return hint;
  return "UTC";
}

/**
 * Manual trigger for the canonical `analytics-refresh` edge function.
 *
 * The edge runtime does the full pipeline:
 *   normalise progress_logs -> analytics_observations
 *   recompute analytics_results
 *   generate deterministic analytics_insights
 *   optionally run LLM insights
 *
 * This is the ONLY canonical pipeline entry point — the Node side never
 * runs normalize/recompute/insights itself. All callers (UI refresh
 * buttons, post-write kicks via `kickAnalyticsRefresh`, cron) hit this
 * edge function so the spine stays single-runtime.
 */
export const triggerAnalyticsRefreshFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const organisationId = await getCurrentOrganisationId();
    const url = process.env.SUPABASE_URL;
    const cronSecret = process.env.CRON_SECRET?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || (!cronSecret && !key)) {
      throw new Error(
        "analytics-refresh is not configured (missing SUPABASE_URL and internal auth secret)",
      );
    }
    const authHeaders: Record<string, string> = cronSecret
      ? { "x-cron-secret": cronSecret }
      : { Authorization: `Bearer ${key!}`, apikey: key! };
    const res = await fetch(`${url}/functions/v1/analytics-refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ user_id: context.userId, organisation_id: organisationId }),
    });
    const text = await res.text();
    if (!res.ok) {
      // Log internal detail server-side only; return a generic error to the client.
      console.error(
        `[analytics-refresh] failed status=${res.status} body=${text.slice(0, 500)} auth=${cronSecret ? "cron" : "service-role"}`,
      );
      throw new Error(`analytics-refresh failed (${res.status})`);
    }
    return { ok: true as const, status: res.status };
  });

/* ============================================================ read API ===== */

export type AnalyticsResultValueJson = {
  // trend
  mean?: number;
  slope?: number;
  direction?: string;
  n?: number;
  // distribution
  buckets?: Array<{ label?: string; min?: number; max?: number; count: number }>;
  total?: number;
  // frequency
  counts?: Array<{ key: string; label?: string; count: number }>;
  kind?: string;
  // engagement
  days_logged?: number;
  window_days?: number;
  completion_rate?: number;
  // relationship
  r?: number;
  pairs?: number;
};

export type AnalyticsBundle = {
  /** Inclusive ISO date the bundle window starts on (window_start). */
  window_start_iso: string;
  /** Inclusive ISO date the bundle window ends on (window_end). */
  window_end_iso: string;
  /**
   * Earliest `log_date` in `progress_logs` for this user, or null when the
   * user has never logged. The /analytics page uses this to cap the back
   * arrow in Archie's week navigator.
   */
  first_log_iso: string | null;
  insights: Array<{
    id: string;
    insight_type: string;
    title: string;
    summary: string | null;
    body: string | null;
    severity: string;
    priority_score: number | null;
    day_part: string | null;
    window_start: string | null;
    window_end: string | null;
    created_at: string;
    evidence_json: AnalyticsResultValueJson | null;
    metadata: AnalyticsResultValueJson | null;
    source_observation_ids: string[] | null;
    source_result_ids: string[] | null;
    source_domain: string | null;
    related_source_domain: string | null;
    generated_by: string | null;
    model_metadata: AnalyticsResultValueJson | null;
  }>;
  results: Array<{
    id: string;
    result_type: string;
    result_key: string;
    result_label: string | null;
    analytics_key: string;
    canonical_key: string | null;
    window_type: string;
    window_start: string;
    window_end: string;
    day_part: string | null;
    value_numeric: number | null;
    value_text: string | null;
    value_json: AnalyticsResultValueJson | null;
    classification_label: string | null;
    classification_rank: number | null;
    sample_count: number;
    strength: number | null;
    confidence: number | null;
    direction: string | null;
    severity: string | null;
    related_analytics_key: string | null;
    related_canonical_key: string | null;
    computed_at: string;
    signal_type: string | null;
    related_signal_type: string | null;
  }>;
  observations_summary: {
    total: number;
    by_signal: Record<string, number>;
    days_covered: number;
  };
  wellness_daily: Array<{
    canonical_key: string;
    log_date: string;
    classification_label: string | null;
  }>;
  wind_down_daily: Array<{
    log_date: string;
    on_time: boolean | null;
  }>;
  wake_daily: Array<{
    log_date: string;
    actual_time: string | null;
    quality_score: number | null;
  }>;
  sleep_daily: Array<{
    log_date: string;
    actual_time: string | null;
    quality_score: number | null;
  }>;
  work_daily: Array<{
    log_date: string;
    start_time: string | null;
    end_time: string | null;
    home_arrival_time: string | null;
    arrived_on_time: boolean | null;
    left_on_time: boolean | null;
    got_home_on_time: boolean | null;
  }>;
  reflection_daily: Array<{
    log_date: string;
    has_reflection: boolean;
    snippet: string | null;
    mood: string | null;
  }>;
  meditation_daily: Array<{
    log_date: string;
    minutes: number | null;
    technique: string | null;
    mood_before: string | null;
    mood_after: string | null;
  }>;
  targets: {
    wake_up_time: string | null;
    sleep_time: string | null;
    wind_down_time: string | null;
    work_start_time: string | null;
  };
};

export const getAnalyticsBundleFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        days: z.number().int().min(1).max(90).optional(),
        /**
         * Optional Monday ISO date (`YYYY-MM-DD`) of the week to load. When
         * present the window is `[week_start, week_start + 6]` and `days`
         * is ignored. When absent the legacy "last N days from today" window
         * is used.
         */
        week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        tz: z.string().trim().min(1).max(80).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<AnalyticsBundle> => {
    const zone = await resolveZoneFor(context.userId, data.tz);
    const todayISO = todayIsoInZone(zone);
    let sinceISO: string;
    let untilISO: string;
    if (data.week_start) {
      // Snap caller-supplied week_start to the Monday of its calendar week,
      // so a Tuesday (or any non-Monday) date can't shift the entire bundle
      // window off by a few days.
      sinceISO = weekStartIso(data.week_start);
      untilISO = shiftIsoDate(sinceISO, 6);
    } else {
      const days = data.days ?? 30;
      sinceISO = shiftIsoDate(todayISO, -(days - 1));
      untilISO = todayISO;
    }
    const { supabase, userId } = context;

    const wellnessKeys = [
      "wellness.hydration",
      "wellness.nutrition",
      "wellness.activity",
      "wellness.mood",
    ];

    const sectionDailyKeys = [
      "wake_up.actual_wake_time",
      "wake_up.morning_quality",
      "sleep.actual_time",
      "sleep.quality",
      "work.start_time",
      "work.end_time",
      "work.home_arrival_time",
      "work.arrived_on_time",
      "work.left_on_time",
      "work.got_home_on_time",
      "meditation.minutes",
      "meditation.technique",
      "meditation.mood_before",
      "meditation.mood_after",
      "reflection.snippet",
      "wellness.mood_tags",
    ];
    // Targets live in `user_preferences` keyed by the onboarding question
    // (`onb_*`). Read by `question_key` — `output_field` is not always set.
    const TARGET_PREF_BY_FIELD: Record<string, string> = {
      wake_up_time: "onb_wake_up_time",
      sleep_time: "onb_sleep_time",
      wind_down_time: "onb_wind_down_time",
      work_start_time: "onb_work_start_time",
    };
    const targetPrefQuestionKeys = Object.values(TARGET_PREF_BY_FIELD);

    // Pre-compute week anchors in the user's zone so the rescue queries can
    // join the same Promise.all as the main reads (saves one round-trip).
    // Bug fix: previously used `new Date(\`${todayISO}T00:00:00Z\`).getUTCDay()`
    // which for users east of UTC where local Monday is still UTC Sunday
    // snapped to the WRONG week. `weekStartIso` is calendar-pure.
    const todayIso = todayISO;
    const currentWeekMonday = weekStartIso(todayIso);
    const previousWeekMonday = shiftIsoDate(currentWeekMonday, -7);
    const rescueCols =
      "id, insight_type, title, summary, body, severity, priority_score, day_part, window_start, window_end, created_at, evidence_json, metadata, source_observation_ids, source_result_ids, source_domain, related_source_domain, generated_by, model_metadata";

    const [
      insightsRes,
      resultsRes,
      obsRes,
      wellnessDailyRes,
      windDownDailyRes,
      sectionDailyRes,
      targetsRes,
      firstLogRes,
      focusRes,
      dailyRes,
      weeklyRes,
    ] = await Promise.all([
      supabase
        .from("analytics_insights")
        .select(
          "id, insight_type, title, summary, body, severity, priority_score, day_part, window_start, window_end, created_at, evidence_json, metadata, source_observation_ids, source_result_ids, source_domain, related_source_domain, generated_by, model_metadata",
        )
        .eq("user_id", userId)
        .eq("status", "active")
        .is("dismissed_at", null)
        .order("priority_score", { ascending: false, nullsFirst: false })
        .limit(20),
      supabase
        .from("analytics_results")
        .select(
          "id, result_type, result_key, result_label, analytics_key, canonical_key, window_type, window_start, window_end, day_part, value_numeric, value_text, value_json, classification_label, classification_rank, sample_count, strength, confidence, direction, severity, related_analytics_key, related_canonical_key, computed_at, signal_type, related_signal_type",
        )
        .eq("user_id", userId)
        .eq("status", "active")
        .gte("window_start", sinceISO)
        .lte("window_start", untilISO)
        .order("computed_at", { ascending: false })
        .limit(100),
      supabase
        .from("analytics_observations")
        .select("signal_type, log_date")
        .eq("user_id", userId)
        .eq("status", "active")
        .gte("log_date", sinceISO)
        .lte("log_date", untilISO),
      supabase
        .from("analytics_observations")
        .select("canonical_key, log_date, classification_label")
        .eq("user_id", userId)
        .eq("status", "active")
        .gte("log_date", sinceISO)
        .lte("log_date", untilISO)
        .in("canonical_key", wellnessKeys)
        .order("log_date", { ascending: true }),
      supabase
        .from("analytics_observations")
        .select("log_date, boolean_value")
        .eq("user_id", userId)
        .eq("status", "active")
        .eq("canonical_key", "wind_down.on_time")
        .gte("log_date", sinceISO)
        .lte("log_date", untilISO)
        .order("log_date", { ascending: true }),
      supabase
        .from("analytics_observations")
        .select(
          "log_date, canonical_key, time_value, numeric_value, boolean_value, category_value, text_value, tag_values",
        )
        .eq("user_id", userId)
        .eq("status", "active")
        .in("canonical_key", sectionDailyKeys)
        .gte("log_date", sinceISO)
        .lte("log_date", untilISO)
        .order("log_date", { ascending: true }),
      supabase
        .from("user_preferences")
        .select("question_key, answer")
        .eq("user_id", userId)
        .in("question_key", targetPrefQuestionKeys),
      // Earliest log_date this user has ever recorded — used by the
      // Archie hero week navigator to cap the back arrow at the user's
      // first logged week.
      supabase
        .from("progress_logs")
        .select("log_date")
        .eq("user_id", userId)
        .order("log_date", { ascending: true })
        .limit(1)
        .maybeSingle(),
      // Focus / Daily / Weekly tab safety net — merged into the same
      // Promise.all so we pay one round-trip, not two.
      supabase
        .from("analytics_insights")
        .select(rescueCols)
        .eq("user_id", userId)
        .eq("status", "active")
        .is("dismissed_at", null)
        .eq("insight_type", "ai_focused")
        .eq("window_start", todayIso)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("analytics_insights")
        .select(rescueCols)
        .eq("user_id", userId)
        .eq("status", "active")
        .is("dismissed_at", null)
        .eq("insight_type", "ai_daily")
        .eq("window_start", todayIso)
        .order("created_at", { ascending: false })
        .limit(2),
      supabase
        .from("analytics_insights")
        .select(rescueCols)
        .eq("user_id", userId)
        .eq("status", "active")
        .is("dismissed_at", null)
        .eq("insight_type", "ai_weekly")
        .in("window_start", [currentWeekMonday, previousWeekMonday])
        .order("created_at", { ascending: false })
        .limit(4),
    ]);

    if (insightsRes.error) throwSupabaseError(insightsRes.error, "insightsRes_error");
    if (resultsRes.error) throwSupabaseError(resultsRes.error, "resultsRes_error");
    if (obsRes.error) throwSupabaseError(obsRes.error, "obsRes_error");
    if (wellnessDailyRes.error) throwSupabaseError(wellnessDailyRes.error, "wellnessDailyRes_error");
    if (windDownDailyRes.error) throwSupabaseError(windDownDailyRes.error, "windDownDailyRes_error");
    if (sectionDailyRes.error) throwSupabaseError(sectionDailyRes.error, "sectionDailyRes_error");
    if (targetsRes.error) throwSupabaseError(targetsRes.error, "targetsRes_error");
    if (firstLogRes.error) throwSupabaseError(firstLogRes.error, "firstLogRes_error");
    if (focusRes.error) throwSupabaseError(focusRes.error, "focusRes_error");
    if (dailyRes.error) throwSupabaseError(dailyRes.error, "dailyRes_error");
    if (weeklyRes.error) throwSupabaseError(weeklyRes.error, "weeklyRes_error");

    // ── Focus / Daily / Weekly tab safety net ───────────────────────────
    // The primary insights query is capped at 20 rows ordered by
    // priority_score; today's `ai_focused` / `ai_daily` / current-week
    // `ai_weekly` can get evicted. We fetched them explicitly above and
    // merge them in here, de-duped by id.
    const baseInsights = (insightsRes.data ?? []) as AnalyticsBundle["insights"];
    const rescueInsights = [
      ...((focusRes.data ?? []) as AnalyticsBundle["insights"]),
      ...((dailyRes.data ?? []) as AnalyticsBundle["insights"]),
      ...((weeklyRes.data ?? []) as AnalyticsBundle["insights"]),
    ];
    const seenIds = new Set(baseInsights.map((i) => i.id));
    const mergedInsights = [
      ...baseInsights,
      ...rescueInsights.filter((i) => {
        if (seenIds.has(i.id)) return false;
        seenIds.add(i.id);
        return true;
      }),
    ];

    const obsRows = obsRes.data ?? [];
    const bySignal: Record<string, number> = {};
    const dates = new Set<string>();
    for (const row of obsRows) {
      const sig = (row.signal_type as string) ?? "unknown";
      bySignal[sig] = (bySignal[sig] ?? 0) + 1;
      if (row.log_date) dates.add(row.log_date as string);
    }

    // ----- Per-domain daily projections -----
    type SectionRow = {
      log_date: string;
      canonical_key: string;
      time_value: string | null;
      numeric_value: number | null;
      boolean_value: boolean | null;
      category_value: string | null;
      text_value: string | null;
      tag_values: string[] | null;
    };
    const sectionRows = (sectionDailyRes.data ?? []) as SectionRow[];

    function dayMap<T>(): Map<string, T> {
      return new Map<string, T>();
    }

    const wakeMap = dayMap<{ actual_time: string | null; quality_score: number | null }>();
    const sleepMap = dayMap<{ actual_time: string | null; quality_score: number | null }>();
    const workMap = dayMap<{
      start_time: string | null;
      end_time: string | null;
      home_arrival_time: string | null;
      arrived_on_time: boolean | null;
      left_on_time: boolean | null;
      got_home_on_time: boolean | null;
    }>();
    const medMap = dayMap<{
      minutes: number | null;
      technique: string | null;
      mood_before: string | null;
      mood_after: string | null;
    }>();
    const reflectionMap = dayMap<{ snippet: string | null; mood: string | null }>();
    function ensureMed(date: string) {
      const cur =
        medMap.get(date) ??
        ({ minutes: null, technique: null, mood_before: null, mood_after: null } as const);
      return { ...cur };
    }

    for (const r of sectionRows) {
      switch (r.canonical_key) {
        case "wake_up.actual_wake_time": {
          const cur = wakeMap.get(r.log_date) ?? { actual_time: null, quality_score: null };
          cur.actual_time = r.time_value ?? cur.actual_time;
          wakeMap.set(r.log_date, cur);
          break;
        }
        case "wake_up.morning_quality": {
          const cur = wakeMap.get(r.log_date) ?? { actual_time: null, quality_score: null };
          cur.quality_score = r.numeric_value ?? cur.quality_score;
          wakeMap.set(r.log_date, cur);
          break;
        }
        case "sleep.actual_time": {
          const cur = sleepMap.get(r.log_date) ?? { actual_time: null, quality_score: null };
          cur.actual_time = r.time_value ?? cur.actual_time;
          sleepMap.set(r.log_date, cur);
          break;
        }
        case "sleep.quality": {
          const cur = sleepMap.get(r.log_date) ?? { actual_time: null, quality_score: null };
          cur.quality_score = r.numeric_value ?? cur.quality_score;
          sleepMap.set(r.log_date, cur);
          break;
        }
        case "work.start_time":
        case "work.end_time":
        case "work.home_arrival_time":
        case "work.arrived_on_time":
        case "work.left_on_time":
        case "work.got_home_on_time": {
          const cur = workMap.get(r.log_date) ?? {
            start_time: null,
            end_time: null,
            home_arrival_time: null,
            arrived_on_time: null,
            left_on_time: null,
            got_home_on_time: null,
          };
          if (r.canonical_key === "work.start_time")
            cur.start_time = r.time_value ?? cur.start_time;
          if (r.canonical_key === "work.end_time") cur.end_time = r.time_value ?? cur.end_time;
          if (r.canonical_key === "work.home_arrival_time")
            cur.home_arrival_time = r.time_value ?? cur.home_arrival_time;
          if (r.canonical_key === "work.arrived_on_time")
            cur.arrived_on_time = r.boolean_value ?? cur.arrived_on_time;
          if (r.canonical_key === "work.left_on_time")
            cur.left_on_time = r.boolean_value ?? cur.left_on_time;
          if (r.canonical_key === "work.got_home_on_time")
            cur.got_home_on_time = r.boolean_value ?? cur.got_home_on_time;
          workMap.set(r.log_date, cur);
          break;
        }
        case "meditation.minutes": {
          const cur = ensureMed(r.log_date);
          cur.minutes = r.numeric_value ?? cur.minutes;
          medMap.set(r.log_date, cur);
          break;
        }
        case "meditation.technique": {
          const cur = ensureMed(r.log_date);
          cur.technique = r.category_value ?? r.text_value ?? cur.technique;
          medMap.set(r.log_date, cur);
          break;
        }
        case "meditation.mood_before": {
          const cur = ensureMed(r.log_date);
          cur.mood_before = r.category_value ?? r.text_value ?? cur.mood_before;
          medMap.set(r.log_date, cur);
          break;
        }
        case "meditation.mood_after": {
          const cur = ensureMed(r.log_date);
          cur.mood_after = r.category_value ?? r.text_value ?? cur.mood_after;
          medMap.set(r.log_date, cur);
          break;
        }
        case "reflection.snippet": {
          const cur = reflectionMap.get(r.log_date) ?? { snippet: null, mood: null };
          const text = r.text_value && r.text_value.trim().length > 0 ? r.text_value.slice(0, 240) : null;
          if (text && !cur.snippet) cur.snippet = text;
          reflectionMap.set(r.log_date, cur);
          break;
        }
        case "wellness.mood_tags": {
          const cur = reflectionMap.get(r.log_date) ?? { snippet: null, mood: null };
          let moodText: string | null = null;
          if (Array.isArray(r.tag_values) && r.tag_values.length) {
            moodText = r.tag_values.slice(0, 2).join(", ");
          } else if (r.category_value) {
            moodText = r.category_value;
          } else if (r.text_value) {
            moodText = r.text_value;
          }
          if (moodText && !cur.mood) cur.mood = moodText.slice(0, 24);
          reflectionMap.set(r.log_date, cur);
          break;
        }
      }
    }

    function asDailyArray<T extends object>(m: Map<string, T>): Array<{ log_date: string } & T> {
      return Array.from(m.entries())
        .map(([log_date, v]) => ({ log_date, ...v }))
        .sort((a, b) => a.log_date.localeCompare(b.log_date));
    }

    // ----- Reflection daily -----
    // Built from `analytics_observations` (canonical_keys
    // reflection.snippet + wellness.mood_tags) populated above by the
    // sectionRows switch — keeps /analytics on the single-source pipeline.
    const reflection_daily = Array.from(reflectionMap.entries())
      .map(([log_date, v]) => ({
        log_date,
        has_reflection: !!(v.snippet && v.snippet.trim().length > 0),
        snippet: v.snippet,
        mood: v.mood,
      }))
      .sort((a, b) => a.log_date.localeCompare(b.log_date));

    // Meditation daily is built above from `analytics_observations`
    // (canonical_keys meditation.*), keeping the /analytics page on the
    // single-source pipeline.
    const meditation_daily = asDailyArray(medMap);

    // ----- Targets -----
    type PrefRow = { question_key: string; answer: unknown };
    const prefRows = (targetsRes.data ?? []) as PrefRow[];
    function prefValue(field: string): string | null {
      const targetQk = TARGET_PREF_BY_FIELD[field];
      const row = prefRows.find((r) => r.question_key === targetQk);
      if (!row) return null;
      const a = row.answer;
      if (typeof a === "string") return a;
      if (a && typeof a === "object" && "value" in (a as Record<string, unknown>)) {
        const v = (a as Record<string, unknown>).value;
        return typeof v === "string" ? v : null;
      }
      return null;
    }

    return {
      window_start_iso: sinceISO,
      window_end_iso: untilISO,
      first_log_iso:
        (firstLogRes.data as { log_date?: string | null } | null)?.log_date ?? null,
      insights: mergedInsights,
      results: (resultsRes.data ?? []) as AnalyticsBundle["results"],
      observations_summary: {
        total: obsRows.length,
        by_signal: bySignal,
        days_covered: dates.size,
      },
      wellness_daily: (wellnessDailyRes.data ?? []) as AnalyticsBundle["wellness_daily"],
      wind_down_daily: (
        (windDownDailyRes.data ?? []) as Array<{ log_date: string; boolean_value: boolean | null }>
      ).map((r) => ({ log_date: r.log_date, on_time: r.boolean_value })),
      wake_daily: asDailyArray(wakeMap),
      sleep_daily: asDailyArray(sleepMap),
      work_daily: asDailyArray(workMap),
      reflection_daily,
      meditation_daily,
      targets: {
        wake_up_time: prefValue("wake_up_time"),
        sleep_time: prefValue("sleep_time"),
        wind_down_time: prefValue("wind_down_time"),
        work_start_time: prefValue("work_start_time"),
      },
    };
  });

/**
 * Delete a single `analytics_insights` row owned by the current user.
 * RLS denies user-side deletes by design (insights are agent-written), so we
 * verify ownership explicitly and use the admin client to perform the delete.
 * Used by the Raw Signals UI on the Insights tabs to let users prune
 * deterministic insight rows that aren't useful.
 */
export const deleteAnalyticsInsightFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const organisationId = await getCurrentOrganisationId();
    const { data: row, error: readErr } = await supabaseAdmin
      .from("analytics_insights")
      .select("id, user_id, organisation_id")
      .eq("id", data.id)
      .maybeSingle();
    if (readErr) throwSupabaseError(readErr, "error");
    if (!row) return { ok: true, deleted: 0 as const };
    if (row.user_id !== context.userId || row.organisation_id !== organisationId) {
      throw new Error("Forbidden");
    }
    const { error } = await supabaseAdmin
      .from("analytics_insights")
      .delete()
      .eq("id", data.id);
    if (error) throwSupabaseError(error, "error");
    return { ok: true, deleted: 1 as const };
  });
