// LLM narrative insight generator. Optional. Skipped when no analytics_agent
// is configured for the requested scope or when LOVABLE_API_KEY is unset.
// deno-lint-ignore-file no-explicit-any

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { isoDate, sha256Hex } from "./math.ts";

export const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

/**
 * Strip any ID / UUID / parenthetical citation that leaks into user-facing
 * insight prose despite the system prompt telling the LLM not to. IDs still
 * live in `cited_result_ids` / `cited_observation_ids` arrays.
 */
function sanitizeInsightText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\s*[\(\[]\s*ids?\s*:[^\)\]]*[\)\]]/gi, "")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

const DEFAULT_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", maxLength: 120 },
    summary: { type: "string", maxLength: 280 },
    body: { type: "string", maxLength: 1200 },
    severity: { type: "string", enum: ["positive", "neutral", "attention"] },
    cited_result_ids: { type: "array", items: { type: "string" } },
    cited_observation_ids: { type: "array", items: { type: "string" } },
  },
  required: ["title", "summary", "body", "severity", "cited_result_ids"],
  additionalProperties: false,
};

export async function generateLLMInsights(
  admin: SupabaseClient,
  input: {
    userId: string;
    organisationId: string;
    scope: "focused" | "daily" | "weekly";
    windowDays?: number;
  },
): Promise<{ status: string; reason?: string; insightId?: string }> {
  const { data: agent } = await admin
    .from("analytics_agents")
    .select("id, organisation_id, agent_key, scope, name, purpose")
    .eq("organisation_id", input.organisationId)
    .eq("scope", input.scope)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!agent) return { status: "skipped_dormant", reason: "no_agent" };

  const { data: version } = await admin
    .from("analytics_agent_versions")
    .select(
      "id, agent_id, version, model, system_prompt, output_schema, guidance, temperature, max_tokens",
    )
    .eq("agent_id", (agent as any).id)
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!version) return { status: "skipped_dormant", reason: "no_version" };

  // Window: weekly = current Mon→Sun (so the recap matches the user's
  // Weekly tab + archives cleanly each Monday). Daily/focused = today.
  const days =
    input.windowDays && input.windowDays > 0 ? input.windowDays : input.scope === "weekly" ? 7 : 1;
  let windowStart: string;
  let windowEnd: string;
  if (input.scope === "weekly") {
    const now = new Date();
    // JS getUTCDay: 0=Sun..6=Sat. Monday-anchored offset.
    const dow = now.getUTCDay();
    const sinceMon = (dow + 6) % 7;
    const mon = new Date(now);
    mon.setUTCDate(now.getUTCDate() - sinceMon);
    const sun = new Date(mon);
    sun.setUTCDate(mon.getUTCDate() + 6);
    windowStart = isoDate(mon);
    windowEnd = isoDate(sun);
  } else {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(end.getUTCDate() - days + 1);
    windowStart = isoDate(start);
    windowEnd = isoDate(end);
  }

  const { data: results } = await admin
    .from("analytics_results")
    .select(
      "id, result_type, result_key, result_label, analytics_key, signal_type, value_numeric, value_text, value_json, classification_label, direction, strength, sample_count, window_start, window_end, source_observation_ids",
    )
    .eq("organisation_id", input.organisationId)
    .eq("user_id", input.userId)
    .eq("status", "active")
    .gte("window_end", windowStart)
    .lte("window_end", windowEnd);
  const { data: detInsights } = await admin
    .from("analytics_insights")
    .select(
      "id, insight_type, title, summary, body, severity, source_result_ids, source_observation_ids, window_start, window_end",
    )
    .eq("organisation_id", input.organisationId)
    .eq("user_id", input.userId)
    .eq("status", "active")
    .eq("generated_by", "deterministic")
    .gte("created_at", `${windowStart}T00:00:00Z`);

  const resultsList = (results ?? []) as any[];
  const detList = (detInsights ?? []) as any[];
  if (!resultsList.length && !detList.length) return { status: "skipped_no_evidence" };

  // ── Weekly: pull agent_daily_metrics + prior week results for deltas ──
  let dailyMetrics: any[] = [];
  let priorWeekResults: any[] = [];
  if (input.scope === "weekly") {
    const { data: dm } = await admin
      .from("agent_daily_metrics")
      .select("agent_key, log_date, metrics")
      .eq("organisation_id", input.organisationId)
      .eq("user_id", input.userId)
      .gte("log_date", windowStart)
      .lte("log_date", windowEnd);
    dailyMetrics = (dm ?? []) as any[];

    const priorEnd = new Date(`${windowStart}T00:00:00Z`);
    priorEnd.setUTCDate(priorEnd.getUTCDate() - 1);
    const priorStart = new Date(priorEnd);
    priorStart.setUTCDate(priorEnd.getUTCDate() - 6);
    const { data: pr } = await admin
      .from("analytics_results")
      .select(
        "id, result_type, result_key, analytics_key, value_numeric, value_text, classification_label, direction",
      )
      .eq("organisation_id", input.organisationId)
      .eq("user_id", input.userId)
      .eq("status", "active")
      .gte("window_end", isoDate(priorStart))
      .lte("window_end", isoDate(priorEnd));
    priorWeekResults = (pr ?? []) as any[];
  }

  // ── Recent focus titles (for novelty + diversity in focused scope) ──
  let alreadySaid: { title: string; day_part: string | null; created_at: string }[] = [];
  if (input.scope === "focused") {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 3);
    const { data: recent } = await admin
      .from("analytics_insights")
      .select("title, day_part, created_at")
      .eq("organisation_id", input.organisationId)
      .eq("user_id", input.userId)
      .eq("insight_type", "ai_focused")
      .eq("status", "active")
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .limit(20);
    alreadySaid = (recent ?? []) as any[];
  }

  // ── Live context for focused scope: today's wellbeing metrics + active
  // habit + wake/wind-down routines. Lets the LLM and the gap-slot fallback
  // cite real numbers ("you're at 400 / 2000 ml") and the user's actual
  // scheduled wake / habit times instead of generic placeholders.
  let liveContext: any = null;
  if (input.scope === "focused") {
    const today = windowEnd;
    const [wbRes, habitRoutineRes, habitTodayRes, wakeRoutineRes] = await Promise.all([
      admin
        .from("agent_daily_metrics")
        .select("metrics")
        .eq("user_id", input.userId)
        .eq("organisation_id", input.organisationId)
        .eq("agent_key", "wellbeing_agent")
        .eq("log_date", today)
        .maybeSingle(),
      admin
        .from("agent_routines")
        .select("scheduled_time, routine_key, custom_text")
        .eq("user_id", input.userId)
        .eq("organisation_id", input.organisationId)
        .eq("agent_key", "habit_agent")
        .eq("status", "active")
        .maybeSingle(),
      admin
        .from("progress_logs")
        .select("answer")
        .eq("user_id", input.userId)
        .eq("organisation_id", input.organisationId)
        .eq("question_key", "prg_habit_completion")
        .eq("log_date", today)
        .maybeSingle(),
      admin
        .from("agent_routines")
        .select("scheduled_time, routine_key")
        .eq("user_id", input.userId)
        .eq("organisation_id", input.organisationId)
        .eq("agent_key", "wake_agent")
        .eq("status", "active")
        .maybeSingle(),
    ]);
    const m: any = wbRes.data?.metrics ?? null;
    const profile = m?.profile ?? {};
    const todayM = m?.today ?? {};
    const habitDone =
      !!habitTodayRes.data?.answer && habitTodayRes.data.answer !== false;
    liveContext = {
      log_date: today,
      wellbeing: {
        water_logged_ml: todayM.waterLoggedMl ?? 0,
        water_target_ml: profile.waterTargetMl ?? null,
        water_remaining_ml: profile.waterTargetMl
          ? Math.max(0, profile.waterTargetMl - (todayM.waterLoggedMl ?? 0))
          : null,
        glasses_logged: todayM.waterLoggedGlasses ?? 0,
        glasses_target: profile.waterTargetGlasses ?? null,
        food_logged_kcal: todayM.foodLoggedKcal ?? 0,
        calorie_target_kcal: profile.calorieTargetKcal ?? null,
        calorie_remaining_kcal: profile.calorieTargetKcal
          ? Math.max(0, profile.calorieTargetKcal - (todayM.foodLoggedKcal ?? 0))
          : null,
        activity_logged_kcal: todayM.activityLoggedKcal ?? 0,
        activity_target_kcal: profile.activityTargetKcal ?? null,
        mood_logged: todayM.mood ?? null,
        energy_logged: todayM.energy ?? null,
      },
      habit: habitRoutineRes.data
        ? {
            routine_key: habitRoutineRes.data.routine_key,
            scheduled_time: habitRoutineRes.data.scheduled_time,
            description: habitRoutineRes.data.custom_text ?? null,
            completed_today: habitDone,
          }
        : null,
      wake: wakeRoutineRes.data
        ? {
            scheduled_time: wakeRoutineRes.data.scheduled_time,
            routine_key: wakeRoutineRes.data.routine_key,
          }
        : null,
    };
  }

  const allowedResultIds = new Set(resultsList.map((r) => r.id));
  const allowedObsIds = new Set<string>();
  for (const r of resultsList)
    for (const id of r.source_observation_ids ?? []) allowedObsIds.add(id);
  for (const i of detList) {
    for (const id of i.source_observation_ids ?? []) allowedObsIds.add(id);
    for (const id of i.source_result_ids ?? []) allowedResultIds.add(id);
  }

  const evidencePacket: any = {
    scope: input.scope,
    window: { start: windowStart, end: windowEnd, days },
    analytics_results: resultsList.map((r) => ({
      id: r.id,
      result_type: r.result_type,
      result_key: r.result_key,
      result_label: r.result_label,
      analytics_key: r.analytics_key,
      signal_type: r.signal_type,
      value_numeric: r.value_numeric,
      value_text: r.value_text,
      value_json: r.value_json,
      classification_label: r.classification_label,
      direction: r.direction,
      strength: r.strength,
      sample_count: r.sample_count,
    })),
    deterministic_insights: detList.map((i) => ({
      id: i.id,
      insight_type: i.insight_type,
      title: i.title,
      summary: i.summary,
      body: i.body,
      severity: i.severity,
      cited_result_ids: i.source_result_ids,
    })),
  };
  if (input.scope === "focused") {
    evidencePacket.already_said = alreadySaid.map((a) => ({
      title: a.title,
      day_part: a.day_part,
    }));
    if (liveContext) evidencePacket.live_context = liveContext;
  }
  if (input.scope === "weekly") {
    evidencePacket.daily_metrics = dailyMetrics;
    evidencePacket.prior_week_results = priorWeekResults.map((r) => ({
      result_type: r.result_type,
      result_key: r.result_key,
      analytics_key: r.analytics_key,
      value_numeric: r.value_numeric,
      value_text: r.value_text,
      classification_label: r.classification_label,
      direction: r.direction,
    }));
  }

  const evidenceHash = await sha256Hex(JSON.stringify(evidencePacket));
  const dedupeKey = ["ai", input.scope, windowStart, windowEnd, evidenceHash].join(":");
  // Window-only key (no evidence hash). For daily/weekly we want at most one
  // active row per window — independent of evidence — and we supersede the
  // prior one before inserting. Focused has its own per-slot key further down.
  const windowDedupeKey = `ai_${input.scope}:${windowStart}`;

  const { data: existing } = await admin
    .from("analytics_insights")
    .select("id")
    .eq("organisation_id", input.organisationId)
    .eq("user_id", input.userId)
    .eq("dedupe_key", dedupeKey)
    .eq("prompt_version_id", (version as any).id)
    // Scope-specific generated_by: writers below set `ai_focused`/`ai_daily`/
    // `ai_weekly` per the ARCHITECTURE.md contract. Match the same value
    // here so dedupe still hits prior rows.
    .eq("generated_by", `ai_${input.scope}`)
    .limit(1);
  if (existing && existing.length > 0)
    return { status: "skipped_dedupe", insightId: existing[0].id };

  const v = version as any;
  const outputSchema =
    v.output_schema && Object.keys(v.output_schema).length > 0
      ? v.output_schema
      : DEFAULT_OUTPUT_SCHEMA;
  const guidanceJson = JSON.stringify(v.guidance ?? {}, null, 2);
  const systemPrompt = [
    v.system_prompt,
    "",
    "## Guidance (safety, disclaimers, escalation, wording constraints)",
    guidanceJson,
    "",
    "## Hard rules",
    "- You may only narrate evidence in the user message. Do not invent facts.",
    "- Cite only `id` values that appear in the evidence packet.",
    "- STRICT: Do NOT include any ID, UUID, or parenthetical citation such as `(id: ...)`, `(id: )`, or `[id: ...]` in `title`, `summary`, or `body`. These fields must be natural prose only. Reference evidence by description (e.g. 'your sleep quality was rated Bad'). IDs go exclusively into `cited_result_ids` and `cited_observation_ids`.",
    "- Do not provide medical diagnosis or clinical advice.",
    "- Follow the guidance block above for tone, disclaimers, and escalation.",
    "- Voice: always address the user in the second person (\"you\", \"your\"). Never use first person (\"I\", \"my\", \"we\", \"our\") or refer to the user in the third person (\"the user\", \"they\"). Example: instead of \"I completed a habit\", write \"You completed a habit\".",
    ...(input.scope === "focused"
      ? [
          "",
          "## Focused-scope rules (READ CAREFULLY)",
          "Each focus slot is shown to the user as the SINGLE most useful action they can take RIGHT NOW. Generic 'log it' / 'check in' / 'reflect' titles are BANNED — they fail QA and get dropped.",
          "",
          "Allowed slot intents by day_part:",
          "- morning (00:00–12:00): waking up on time vs the user's scheduled wake_time, getting to work on time, a real breakfast action (eat / prep / log lunch box), planning the top task of the day, doing the active habit BEFORE work if it's scheduled in the morning.",
          "- afternoon (12:00–18:00): hydration vs target (cite glasses logged / remaining), nutrition vs calorie target (cite kcal logged / remaining), activity / movement (specific minutes), or a quick mood/energy check tied to a real logged value.",
          "- evening (18:00–24:00): wind-down ritual, reflection on today, lights-out time vs tomorrow's wake target, meditation, sleep prep. NO morning/afternoon topics in the evening slot.",
          "",
          "Each slot MUST:",
          "1. Use the `live_context` block in the evidence packet to cite a real number or time (e.g. 'You're 1200 ml short of your 2000 ml target', 'Lights down by 22:30 to hit your 07:00 wake'). If `live_context` has no relevant number, cite a real result_label or classification_label from analytics_results.",
          "2. Start with a concrete imperative verb (drink, eat, walk, dim, breathe, set, prep, write, stretch, sit, call, message). NEVER start with: log, check, reflect, consider, acknowledge, monitor, observe, notice, think, rate, review, focus on, look at, take a moment, be aware, remember.",
          "3. Be doable in under 15 minutes.",
          "4. Be time-bound (e.g. 'before 14:00', 'in the next 30 minutes', 'by 22:30').",
        ]
      : []),
    ...(input.scope === "weekly"
      ? [
          "",
          "## Weekly-recap rules (READ CAREFULLY)",
          "Emit `sections[]` in this canonical order, using these EXACT titles (case-sensitive) so the UI can order them:",
          "1. Wake",
          "2. Work",
          "3. Habit",
          "4. Wellness Score  — ALWAYS include if the user has ANY progress this week. Cite `evidence_packet.daily_metrics` (average wellness_score, delta vs prior week, good/okay/bad day counts).",
          "5. Wellbeing",
          "6. Hydration",
          "7. Nutrition",
          "8. Activity",
          "9. Wind Down",
          "10. Meditation",
          "11. Reflection  — ALWAYS include if the user logged any reflection entries this week. Skip only if there are zero reflection observations.",
          "12. Sleep",
          "Skip OTHER pillars (Wake, Work, Habit, Wellbeing, Hydration, Nutrition, Activity, Wind Down, Meditation, Sleep) only when they have no evidence — never pad.",
          "FORBIDDEN: do not emit a standalone `Mood` section. Mood evidence (mood tags, mood trend) must be folded into the Wellbeing section's body or metrics.",
          "Keep `wins[]` (positive momentum) and `concerns[]` (work on next week) as short, concrete bullets tied to real numbers.",
        ]
      : []),
  ].join("\n");
  const userMessage = `Evidence packet:\n${JSON.stringify(evidencePacket)}`;

  const tool = {
    type: "function",
    function: {
      name: "write_narrative_insight",
      description:
        "Write a single narrative insight that summarises the provided evidence. Cite only IDs present in the evidence packet.",
      parameters: outputSchema,
    },
  };
  const llmBody: any = {
    model: v.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    tools: [tool],
    tool_choice: { type: "function", function: { name: "write_narrative_insight" } },
  };
  if (v.temperature != null) llmBody.temperature = v.temperature;
  if (v.max_tokens != null) llmBody.max_tokens = v.max_tokens;

  const started = Date.now();
  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(llmBody),
  });
  if (res.status === 429) return { status: "failed", reason: "rate_limited" };
  if (res.status === 402) return { status: "failed", reason: "payment_required" };
  if (!res.ok) return { status: "failed", reason: `gateway_${res.status}` };
  const json = await res.json();
  const call = json?.choices?.[0]?.message?.tool_calls?.[0];
  let args: any = {};
  try {
    args = call?.function?.arguments ? JSON.parse(call.function.arguments) : {};
  } catch {
    return { status: "failed", reason: "invalid_json" };
  }
  const citedResultIds = Array.isArray(args.cited_result_ids)
    ? args.cited_result_ids
        .filter((x: unknown): x is string => typeof x === "string")
        .filter((id: string) => allowedResultIds.has(id))
    : [];
  const citedObsIds = Array.isArray(args.cited_observation_ids)
    ? args.cited_observation_ids
        .filter((x: unknown): x is string => typeof x === "string")
        .filter((id: string) => allowedObsIds.has(id))
    : [];
  if (!citedResultIds.length && !citedObsIds.length)
    return { status: "failed", reason: "no_valid_citations" };

  const baseMeta = {
    model: v.model,
    agent_key: (agent as any).agent_key,
    agent_version: v.version,
    latency_ms: Date.now() - started,
    usage: json?.usage ?? null,
  };
  const allowedSeverity = (s: unknown) =>
    typeof s === "string" && ["positive", "neutral", "attention"].includes(s) ? s : "neutral";

  // ── Focused scope: fan out into 1–3 per-slot rows (morning/afternoon/evening) ──
  if (input.scope === "focused" && Array.isArray(args.focus_slots) && args.focus_slots.length > 0) {
    const BANNED_VERBS = [
      "acknowledge",
      "reflect",
      "consider",
      "check",
      "maintain",
      "address",
      "monitor",
      "observe",
      "notice",
      "think",
      "take a moment",
      "be aware",
      "rate",
      "remember",
      "review",
      "focus on",
      "look at",
      "log it",
      "log",
      "log your",
      "log a",
      "log the",
      "spend",
    ];
    const isBanned = (title: string) => {
      const t = title.trim().toLowerCase();
      return BANNED_VERBS.some((v) => t === v || t.startsWith(v + " "));
    };
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const recentTitleSet = new Set(alreadySaid.map((a) => norm(a.title)));
    const isRepeat = (title: string) => {
      const n = norm(title);
      if (recentTitleSet.has(n)) return true;
      // first 6 words match → near-duplicate
      const head = n.split(" ").slice(0, 6).join(" ");
      for (const prior of recentTitleSet) {
        if (prior.startsWith(head) && head.length > 0) return true;
      }
      return false;
    };

    const seen = new Set<string>();
    const citedKeysPerSlot = new Set<string>();
    const rows = [] as any[];

    const ALLOWED_AGENT_KEYS = new Set([
      "wellbeing_agent",
      "habit_agent",
      "wake_agent",
      "meditation_agent",
    ]);

    // ── Pass 1: keep slots that survive banned-verb + novelty + diversity ──
    for (const slot of args.focus_slots) {
      const dp = slot?.day_part;
      if (!["morning", "afternoon", "evening"].includes(dp)) continue;
      if (seen.has(dp)) continue;
      if (!slot?.title || !slot?.summary) continue;
      if (isBanned(String(slot.title))) continue;
      if (isRepeat(String(slot.title))) continue;
      // diversity: do not cite the same analytics_key as another slot in this batch
      const slotResultIds: string[] = Array.isArray(slot.cited_result_ids)
        ? slot.cited_result_ids.filter((x: unknown) => typeof x === "string")
        : citedResultIds;
      const slotKeys = new Set(
        resultsList
          .filter((r) => slotResultIds.includes(r.id))
          .map((r) => r.analytics_key as string),
      );
      let dupKey = false;
      for (const k of slotKeys) {
        if (citedKeysPerSlot.has(k)) {
          dupKey = true;
          break;
        }
      }
      if (dupKey) continue;
      for (const k of slotKeys) citedKeysPerSlot.add(k);
      seen.add(dp);
      const severity = allowedSeverity(slot.severity);
      const slotAgentKey =
        typeof slot.agent_key === "string" && ALLOWED_AGENT_KEYS.has(slot.agent_key)
          ? slot.agent_key
          : null;
      const notifyEligible =
        slotAgentKey !== null &&
        severity !== "positive" &&
        slot.notify_eligible !== false;
      rows.push({
        organisation_id: input.organisationId,
        user_id: input.userId,
        insight_type: "ai_focused",
        agent_key: slotAgentKey,
        title: sanitizeInsightText(String(slot.title)).slice(0, 120),
        summary: sanitizeInsightText(String(slot.summary)).slice(0, 280),
        body: slot.body ? sanitizeInsightText(String(slot.body)).slice(0, 600) : null,
        severity,
        generated_by: "ai_focused",
        status: "active",
        source_result_ids: citedResultIds,
        source_observation_ids: citedObsIds,
        evidence_json: evidencePacket,
        prompt_version_id: v.id,
        model_metadata: baseMeta,
        dedupe_key: `${dedupeKey}:${dp}`,
        window_start: windowStart,
        window_end: windowEnd,
        day_part: dp,
        metadata: {
          scope: input.scope,
          days,
          day_part: dp,
          agent_key: slotAgentKey,
          notify_eligible: notifyEligible,
        },
      });
    }

    // ── Pass 2: deterministic gap-slot fallback for empty windows ──
    const allSlots = ["morning", "afternoon", "evening"] as const;
    const missing = allSlots.filter((s) => !seen.has(s));
    if (missing.length > 0) {
      // worst pillar = analytics_results row signalling trouble, not already cited
      const cited = new Set(citedKeysPerSlot);
      const isBadLabel = (l: string | null) => {
        if (!l) return false;
        const x = l.toLowerCase();
        return ["bad", "low", "poor", "warning", "alert", "declining", "skipped"].some((w) =>
          x.includes(w),
        );
      };
      const candidates = resultsList
        .filter((r) => !cited.has(r.analytics_key))
        .filter(
          (r) =>
            isBadLabel(r.classification_label) ||
            r.direction === "declining" ||
            (typeof r.value_numeric === "number" && r.value_numeric < 0.5),
        )
        .sort((a, b) => (a.value_numeric ?? 1) - (b.value_numeric ?? 1));
      const fallbackPool =
        candidates.length > 0
          ? candidates
          : resultsList.filter((r) => !cited.has(r.analytics_key));

      const pillarName = (key: string): string => {
        const head = (key.split(".")[0] ?? key).replace(/_/g, " ");
        // Capitalise first letter
        return head.charAt(0).toUpperCase() + head.slice(1);
      };
      // Time-of-day appropriate pillars. Sleep / wind-down only belong in
      // the evening; mornings/afternoons should focus on hydration, mood,
      // habit, work, etc. Anything outside the allow-list is filtered out
      // of the fallback pool for that slot.
      const slotPillarPrefixes: Record<(typeof allSlots)[number], string[]> = {
        // Morning: wake, hydration, mood, work, habit, planning-type signals
        morning: [
          "wake",
          "wake_up",
          "wellness.hydration",
          "wellness.mood",
          "wellness.mood_tags",
          "wellness.energy",
          "work",
          "habit",
          "planning",
        ],
        // Afternoon: hydration, nutrition, activity, mood, work, habit
        afternoon: [
          "wellness.hydration",
          "wellness.nutrition",
          "wellness.activity",
          "wellness.outdoor_feeling",
          "wellness.mood",
          "wellness.mood_tags",
          "wellness.energy",
          "work",
          "habit",
        ],
        // Evening: wind-down, sleep, reflection, meditation
        evening: [
          "wind_down",
          "sleep",
          "reflection",
          "meditation",
          "wellness.mood",
          "wellness.mood_tags",
        ],
      };
      const isAllowedForSlot = (key: string, dp: (typeof allSlots)[number]) => {
        const prefixes = slotPillarPrefixes[dp];
        return prefixes.some(
          (p) => key === p || key.startsWith(`${p}.`) || key.startsWith(`${p}_`),
        );
      };

      const usedFallbackIds = new Set<string>();

      // Per-pillar concrete action templates for the deterministic fallback.
      // Each template produces a real imperative + numeric/time target so the
      // gap-slot rows look identical to LLM-authored ones, and so the
      // notification planner can dispatch them without re-asking the model.
      type TplCtx = {
        pillar: string;
        label: string;
        toneSummary: string;
        slot: (typeof allSlots)[number];
        live: any;
      };
      type Template = {
        agent_key: string | null;
        title: (c: TplCtx) => string;
        summary: (c: TplCtx) => string;
        notify_eligible: boolean;
      };
      const slotEndTime: Record<(typeof allSlots)[number], string> = {
        morning: "12:00",
        afternoon: "18:00",
        evening: "22:00",
      };
      const fmtHm = (t: string | null | undefined): string | null => {
        if (!t || typeof t !== "string") return null;
        const parts = t.split(":");
        if (parts.length < 2) return null;
        return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
      };
      const PILLAR_TEMPLATES: Array<{ match: RegExp; template: Template }> = [
        {
          match: /^wellness\.hydration|hydration/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) => {
              const wb = c.live?.wellbeing;
              const remaining = wb?.water_remaining_ml;
              const glassesLeft =
                wb?.glasses_target != null && wb?.glasses_logged != null
                  ? Math.max(0, wb.glasses_target - wb.glasses_logged)
                  : null;
              if (glassesLeft && glassesLeft > 0) {
                return `Drink a glass of water now — ${glassesLeft} to go before ${slotEndTime[c.slot]}`;
              }
              if (remaining && remaining > 0) {
                return `Drink ${Math.round(remaining)} ml more before ${slotEndTime[c.slot]}`;
              }
              return `Drink a glass of water before ${slotEndTime[c.slot]}`;
            },
            summary: (c) => {
              const wb = c.live?.wellbeing;
              if (wb?.water_target_ml && wb?.water_logged_ml != null) {
                return `You're at ${wb.water_logged_ml} of ${wb.water_target_ml} ml today. A glass now keeps you on track.`;
              }
              return `Your hydration ${c.toneSummary}. A glass now keeps you on target before ${slotEndTime[c.slot]}.`;
            },
            notify_eligible: true,
          },
        },
        {
          match: /^wellness\.nutrition|nutrition|food|calorie/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) => {
              const meal = c.slot === "morning" ? "breakfast" : c.slot === "afternoon" ? "lunch" : "dinner";
              return `Eat ${meal} before ${slotEndTime[c.slot]}`;
            },
            summary: (c) => {
              const wb = c.live?.wellbeing;
              if (wb?.calorie_target_kcal && wb?.calorie_remaining_kcal != null) {
                return `You're at ${wb.food_logged_kcal} of ${wb.calorie_target_kcal} kcal today — ${wb.calorie_remaining_kcal} kcal still to go.`;
              }
              return `Your food ${c.toneSummary}. A real meal now keeps energy steady.`;
            },
            notify_eligible: true,
          },
        },
        {
          match: /^wellness\.activity|activity|movement/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) =>
              c.slot === "morning"
                ? "Walk 10 minutes after breakfast"
                : c.slot === "afternoon"
                  ? "Walk 10 minutes after lunch"
                  : "Stretch for 5 minutes before bed",
            summary: (c) => {
              const wb = c.live?.wellbeing;
              if (wb?.activity_target_kcal && (wb.activity_logged_kcal ?? 0) < wb.activity_target_kcal) {
                return `You've burned ${wb.activity_logged_kcal ?? 0} of ${wb.activity_target_kcal} active kcal today.`;
              }
              return `Your activity ${c.toneSummary}. Ten minutes is enough to shift the dial.`;
            },
            notify_eligible: true,
          },
        },
        {
          match: /^wellness\.mood|mood/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) =>
              c.slot === "morning"
                ? "Name one thing you're looking forward to"
                : c.slot === "afternoon"
                  ? "Take three slow breaths at your desk"
                  : "Write one line about today",
            summary: (c) => `Your mood ${c.toneSummary}. A 60-second reset shifts the rest of the ${c.slot}.`,
            notify_eligible: false,
          },
        },
        {
          match: /^wellness\.energy|energy/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) =>
              c.slot === "afternoon"
                ? "Step outside for 5 minutes of daylight"
                : "Drink a glass of water and stand up for 2 minutes",
            summary: (c) => `Your energy ${c.toneSummary}. A small movement break breaks the slump.`,
            notify_eligible: false,
          },
        },
        {
          match: /^habit/,
          template: {
            agent_key: "habit_agent",
            title: (c) => {
              const h = c.live?.habit;
              const sched = fmtHm(h?.scheduled_time) ?? slotEndTime[c.slot];
              const name = h?.description ? String(h.description).slice(0, 40) : "your habit";
              if (h?.completed_today) return `Set up tomorrow's ${name}`;
              return `Do ${name} before ${sched}`;
            },
            summary: (c) => {
              const h = c.live?.habit;
              if (h?.completed_today) return `Habit done for today — a 60-second prep now makes tomorrow effortless.`;
              const sched = fmtHm(h?.scheduled_time);
              if (sched) return `Your habit is scheduled for ${sched}. One rep now keeps the streak alive.`;
              return `Your habit ${c.toneSummary}. A small rep now keeps the streak alive.`;
            },
            notify_eligible: true,
          },
        },
        {
          match: /^wake/,
          template: {
            agent_key: "wake_agent",
            title: (c) => {
              const w = c.live?.wake;
              const sched = fmtHm(w?.scheduled_time);
              if (c.slot === "evening" && sched) return `Be in bed 8 hours before ${sched}`;
              if (c.slot === "morning" && sched) return `Plan your top task for the day`;
              return "Set tomorrow's wake time tonight";
            },
            summary: (c) => {
              const w = c.live?.wake;
              const sched = fmtHm(w?.scheduled_time);
              if (sched) return `Your wake target is ${sched}. A clear bedtime anchor sets up tomorrow.`;
              return `Your wake routine ${c.toneSummary}. A clear anchor sets up the day.`;
            },
            notify_eligible: false,
          },
        },
        {
          match: /^meditation/,
          template: {
            agent_key: "meditation_agent",
            title: (c) =>
              c.slot === "morning"
                ? "Sit for 3 minutes before your day starts"
                : c.slot === "afternoon"
                  ? "Take a 3-minute breathing break"
                  : "Sit for 5 minutes before bed",
            summary: (c) => `Your meditation ${c.toneSummary}. Five minutes resets the nervous system.`,
            notify_eligible: true,
          },
        },
        {
          match: /^wind_down|wind-down/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) => {
              const w = c.live?.wake;
              const sched = fmtHm(w?.scheduled_time);
              if (sched) {
                const [h] = sched.split(":").map(Number);
                const lightsHour = ((h - 9) + 24) % 24;
                return `Lights down by ${String(lightsHour).padStart(2, "0")}:30 tonight`;
              }
              return "Lights down by 22:30 tonight";
            },
            summary: (c) => `Your wind-down ${c.toneSummary}. Dim lights cue your body to wind down.`,
            notify_eligible: true,
          },
        },
        {
          match: /^sleep/,
          template: {
            agent_key: "wellbeing_agent",
            title: (c) => {
              const w = c.live?.wake;
              const sched = fmtHm(w?.scheduled_time);
              if (sched) {
                const [h, m] = sched.split(":").map(Number);
                let bedHour = (h - 8 + 24) % 24;
                return `Be in bed by ${String(bedHour).padStart(2, "0")}:${String(m).padStart(2, "0")} tonight`;
              }
              return "Be in bed by 23:00 tonight";
            },
            summary: (c) => `Your sleep ${c.toneSummary}. An earlier bedtime is the simplest lever.`,
            notify_eligible: true,
          },
        },
        {
          match: /^reflection/,
          template: {
            agent_key: "wellbeing_agent",
            title: () => "Write one line about today before bed",
            summary: (c) => `Your reflections ${c.toneSummary}. A two-line note now helps tomorrow start cleaner.`,
            notify_eligible: false,
          },
        },
      ];
      const templateFor = (analyticsKey: string): Template | null => {
        for (const t of PILLAR_TEMPLATES) {
          if (t.match.test(analyticsKey)) return t.template;
        }
        return null;
      };

      for (let i = 0; i < missing.length; i++) {
        const dp = missing[i];
        const slotPool = fallbackPool.filter(
          (r) => isAllowedForSlot(r.analytics_key as string, dp) && !usedFallbackIds.has(r.id),
        );
        const src = slotPool[0];
        if (!src) continue;
        usedFallbackIds.add(src.id);
        const pillar = pillarName(src.analytics_key);
        const label =
          (src.result_label && String(src.result_label)) ||
          src.analytics_key.replace(/[._]/g, " ");
        const tone = src.classification_label
          ? `was last rated "${src.classification_label}"`
          : src.direction === "declining"
            ? "has been trending down"
            : "needs a quick check-in";
        const template = templateFor(String(src.analytics_key));
        if (!template) continue;
        const tplCtx: TplCtx = {
          pillar: pillar.toLowerCase(),
          label: label.toLowerCase(),
          toneSummary: tone,
          slot: dp,
          live: liveContext,
        };
        const title = template.title(tplCtx).slice(0, 120);
        if (isBanned(title)) continue;
        const summary = template.summary(tplCtx).slice(0, 280);
        const notifyEligible = template.notify_eligible;
        rows.push({
          organisation_id: input.organisationId,
          user_id: input.userId,
          insight_type: "ai_focused",
          agent_key: template.agent_key,
          title,
          summary,
          body: null,
          severity: "attention",
          generated_by: "ai_focused",
          status: "active",
          source_result_ids: [src.id],
          source_observation_ids: citedObsIds,
          evidence_json: evidencePacket,
          prompt_version_id: v.id,
          model_metadata: { ...baseMeta, fallback: "gap_slot" },
          dedupe_key: `${dedupeKey}:${dp}:gap`,
          window_start: windowStart,
          window_end: windowEnd,
          day_part: dp,
          metadata: {
            scope: input.scope,
            days,
            day_part: dp,
            fallback: "gap_slot",
            agent_key: template.agent_key,
            notify_eligible: notifyEligible,
            analytics_key: String(src.analytics_key),
          },
        });
      }
    }

    // Note: we no longer early-return on empty `rows`. The placeholder pass
    // below guarantees at least one row per active block, so the Focus card
    // never gets stuck on "No morning insight yet" because the LLM had
    // nothing to say.

    // ── Stable per-slot dedupe + supersede prior active rows ──
    // Each row stays in the day_part it was planned for. Reslotting was
    // removed because it could move a row out of (e.g.) "morning" into
    // "evening", leaving morning empty and breaking the Focus card.
    const finalRows = rows.map((r) => ({
      ...r,
      dedupe_key: `ai_focused:${windowStart}:${r.day_part}`,
    }));
    // Collapse to one row per day_part (keep first, drop later duplicates
    // that may have appeared after re-slotting).
    const byDp = new Map<string, any>();
    for (const r of finalRows) if (!byDp.has(r.day_part)) byDp.set(r.day_part, r);

    // ── Guarantee one row per active block so the Focus card always has
    // something to show. If the LLM + gap-slot fallback still left a slot
    // empty, emit a clearly-labelled placeholder row. The UI renders the
    // title; `metadata.placeholder = true` lets downstream code know this
    // isn't a real recommendation.
    const allSlotsFinal = ["morning", "afternoon", "evening"] as const;
    const placeholderTitle: Record<(typeof allSlotsFinal)[number], string> = {
      morning: "Quiet morning — keep logging to unlock a recommendation",
      afternoon: "Quiet afternoon — keep logging to unlock a recommendation",
      evening: "Quiet evening — keep logging to unlock a recommendation",
    };
    const placeholderSummary: Record<(typeof allSlotsFinal)[number], string> = {
      morning:
        "No strong morning signal yet. Log a wake check-in or a glass of water and a fresh suggestion will appear.",
      afternoon:
        "No strong afternoon signal yet. Log hydration, a walk, or how work is going and a fresh suggestion will appear.",
      evening:
        "No strong evening signal yet. Log a wind-down check-in or a reflection and a fresh suggestion will appear.",
    };
    // Don't clobber an existing active row in this window with a placeholder.
    // We only fill genuinely-empty slots.
    const { data: existingActive } = await admin
      .from("analytics_insights")
      .select("day_part")
      .eq("organisation_id", input.organisationId)
      .eq("user_id", input.userId)
      .eq("insight_type", "ai_focused")
      .eq("status", "active")
      .eq("window_start", windowStart);
    const existingDayParts = new Set<string>(
      (existingActive ?? [])
        .map((r: any) => r.day_part)
        .filter((dp: unknown): dp is string => typeof dp === "string"),
    );
    for (const dp of allSlotsFinal) {
      if (byDp.has(dp)) continue;
      if (existingDayParts.has(dp)) continue;
      byDp.set(dp, {
        organisation_id: input.organisationId,
        user_id: input.userId,
        insight_type: "ai_focused",
        agent_key: null,
        title: placeholderTitle[dp],
        summary: placeholderSummary[dp],
        body: null,
        severity: "neutral",
        generated_by: "ai_focused",
        status: "active",
        source_result_ids: [],
        source_observation_ids: [],
        evidence_json: evidencePacket,
        prompt_version_id: v.id,
        model_metadata: { ...baseMeta, fallback: "placeholder" },
        dedupe_key: `ai_focused:${windowStart}:${dp}`,
        window_start: windowStart,
        window_end: windowEnd,
        day_part: dp,
        metadata: {
          scope: input.scope,
          days,
          day_part: dp,
          placeholder: true,
          notify_eligible: false,
        },
      });
    }
    const insertRows = Array.from(byDp.values());

    const targetDayParts = insertRows.map((r) => r.day_part as string);
    if (targetDayParts.length > 0) {
      const { error: supErr } = await admin
        .from("analytics_insights")
        // Also null out dedupe_key on supersede so the partial-unique index
        // (org, user, dedupe_key) WHERE dedupe_key IS NOT NULL doesn't
        // collide when we re-insert the slot's new row.
        .update({
          status: "superseded",
          dedupe_key: null,
          updated_at: new Date().toISOString(),
        })
        .eq("organisation_id", input.organisationId)
        .eq("user_id", input.userId)
        .eq("insight_type", "ai_focused")
        .eq("window_start", windowStart)
        .in("day_part", targetDayParts);
      if (supErr) console.warn("[llm-insights] supersede prior focus rows failed:", supErr.message);
    }

    const { data: inserted, error: insertErr } = await admin
      .from("analytics_insights")
      .insert(insertRows)
      .select("id");
    if (insertErr) return { status: "failed", reason: insertErr.message };
    return { status: "written", insightId: (inserted as any[])?.[0]?.id };
  }

  // ── Daily / Weekly: single narrative row ──
  if (!args.title || !args.summary) return { status: "failed", reason: "missing_required_fields" };

  // For the weekly recap we let the LLM emit a structured `sections[]`
  // (per-agent paragraphs + per-pillar metric rows) plus `wins[]` /
  // `concerns[]`. We persist them inside evidence_json so the UI can
  // render the rich layout without a schema migration.
  // Sanitize every string the LLM emits inside the rich weekly recap —
  // section titles/bodies, metric labels/values, win/concern bullets — so
  // a stray UUID or "(id: …)" citation can't leak through evidence_json.
  const sanitizeMetric = (m: any) =>
    m && typeof m === "object"
      ? {
          ...m,
          label: typeof m.label === "string" ? sanitizeInsightText(m.label) : m.label,
          value: typeof m.value === "string" ? sanitizeInsightText(m.value) : m.value,
          target: typeof m.target === "string" ? sanitizeInsightText(m.target) : m.target ?? null,
          delta: typeof m.delta === "string" ? sanitizeInsightText(m.delta) : m.delta ?? null,
        }
      : m;
  const sanitizeSection = (s: any) =>
    s && typeof s === "object"
      ? {
          ...s,
          title: typeof s.title === "string" ? sanitizeInsightText(s.title) : s.title,
          body: typeof s.body === "string" ? sanitizeInsightText(s.body) : s.body,
          metrics: Array.isArray(s.metrics) ? s.metrics.map(sanitizeMetric) : s.metrics,
        }
      : s;
  const sanitizeBullets = (xs: unknown) =>
    Array.isArray(xs) ? xs.map((x) => (typeof x === "string" ? sanitizeInsightText(x) : x)) : [];
  const richWeekly =
    input.scope === "weekly"
      ? {
          headline: typeof args.headline === "string" ? sanitizeInsightText(args.headline) : null,
          sections: Array.isArray(args.sections) ? args.sections.map(sanitizeSection) : [],
          wins: sanitizeBullets(args.wins),
          concerns: sanitizeBullets(args.concerns),
          wellness_recap:
            args.wellness_recap && typeof args.wellness_recap === "object"
              ? args.wellness_recap
              : null,
        }
      : null;
  const enrichedEvidence =
    richWeekly !== null ? { ...evidencePacket, recap: richWeekly } : evidencePacket;

  const insertRow = {
    organisation_id: input.organisationId,
    user_id: input.userId,
    insight_type: `ai_${input.scope}`,
    title: sanitizeInsightText(args.title),
    summary: sanitizeInsightText(args.summary),
    body: args.body ? sanitizeInsightText(args.body) : null,
    severity: allowedSeverity(args.severity),
    generated_by: `ai_${input.scope}`,
    status: "active",
    source_result_ids: citedResultIds,
    source_observation_ids: citedObsIds,
    evidence_json: enrichedEvidence,
    prompt_version_id: v.id,
    model_metadata: baseMeta,
    dedupe_key: windowDedupeKey,
    window_start: windowStart,
    window_end: windowEnd,
    metadata: { scope: input.scope, days },
  };
  // Insert-first ordering: if we superseded prior rows BEFORE the insert and
  // the insert failed, the window would be left with zero active rows. Free
  // the dedupe_key on prior rows first (so the partial-unique index can't
  // collide), then insert the new row, then supersede everything else.
  const { error: clearErr } = await admin
    .from("analytics_insights")
    .update({ dedupe_key: null, updated_at: new Date().toISOString() })
    .eq("organisation_id", input.organisationId)
    .eq("user_id", input.userId)
    .eq("insight_type", `ai_${input.scope}`)
    .eq("dedupe_key", windowDedupeKey);
  if (clearErr)
    console.warn(`[llm-insights] clear ${input.scope} dedupe_key failed:`, clearErr.message);

  const { data: inserted, error: insertErr } = await admin
    .from("analytics_insights")
    .insert(insertRow)
    .select("id")
    .single();
  if (insertErr) return { status: "failed", reason: insertErr.message };
  const newId = (inserted as any).id as string;

  // Only after a successful insert do we mark prior active rows for this
  // window as superseded — guarantees ≥1 active row per (window, scope).
  const { error: supErr } = await admin
    .from("analytics_insights")
    .update({ status: "superseded", updated_at: new Date().toISOString() })
    .eq("organisation_id", input.organisationId)
    .eq("user_id", input.userId)
    .eq("insight_type", `ai_${input.scope}`)
    .eq("status", "active")
    .eq("window_start", windowStart)
    .neq("id", newId);
  if (supErr)
    console.warn(`[llm-insights] supersede prior ${input.scope} rows failed:`, supErr.message);
  return { status: "written", insightId: newId };
}
