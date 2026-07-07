// notification-planner — Smart Notification engine.
//
// Runs on a cron (every ~5 min). For each user whose local time falls inside
// an active rule window, loads minimal context (today's agent_daily_metrics +
// today's progress_logs + active habit routine), evaluates each rule, applies
// caps + quiet hours + per-rule dedup, asks Lovable AI Gateway to write the
// copy (with a deterministic fallback), then dispatches via the shared
// `notify.ts` to push + in_app channels.
//
// Auth: same `x-cron-secret` contract as routine-trigger. Fails closed if
// CRON_SECRET env is missing.
//
// Manual "fire now for this user" supported via POST { force: true, user_id }.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendNotification, type NotificationChannel } from "../_shared/notify.ts";
import { todayIsoInZone, isValidIanaTimezone } from "../_shared/local-date.ts";
import {
  prefKeyForAgent,
  defaultEnabledForAgent,
} from "../_shared/notification-agents.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function checkCronSecret(req: Request): boolean {
  const provided = req.headers.get("x-cron-secret") ?? "";
  const enc = new TextEncoder();
  const a = enc.encode(provided);
  const b = enc.encode(CRON_SECRET);
  if (CRON_SECRET.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ---------- types ----------
interface NotificationRule {
  rule_key: string;
  agent_key: string;
  window_start: string; // "HH:MM:SS"
  window_end: string;
  default_title: string;
  default_body: string;
  max_per_day: number;
  enabled: boolean;
  trigger_doc?: string | null;
}

interface UserCtx {
  user_id: string;
  organisation_id: string;
  first_name: string | null;
  timezone: string;
  local_now_min: number;
  local_date: string;
  // Intensity caps
  intensity: "low" | "moderate" | "high";
  global_cap: number;
  per_agent_cap: number;
  // Per-agent enable toggles (from user_preferences)
  prefs: Record<string, unknown>;
}

// ---------- helpers ----------
function parseHMS(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

function localNowMin(tz: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return parseInt(get("hour"), 10) * 60 + parseInt(get("minute"), 10);
}

function intensityCaps(level: string | null | undefined): {
  intensity: "low" | "moderate" | "high";
  global_cap: number;
  per_agent_cap: number;
} {
  if (level === "low") return { intensity: "low", global_cap: 3, per_agent_cap: 1 };
  if (level === "high") return { intensity: "high", global_cap: 10, per_agent_cap: 4 };
  return { intensity: "moderate", global_cap: 6, per_agent_cap: 2 };
}

// ---------- rule evaluators ----------
// Each evaluator is now PURE — receives prefetched DayContext, returns
// either a `facts` object (rule fires) or null. All DB reads happen once
// in loadDayContext() before the rule loop runs (audit #1).
type Facts = Record<string, unknown>;
type Eval = (ctx: UserCtx, day: DayContext) => Facts | null;

interface DayContext {
  wellbeing_metrics: any | null;
  habit: {
    routine: { scheduled_time: string | null; routine_key: string | null } | null;
    completed_today: boolean;
    streak: number;
  } | null;
  /**
   * Today's ai_focused rows produced by the analytics_focused agent.
   * These are the single source of truth for opportunistic notifications —
   * the `focus_action` rule picks one based on local_now and dispatches it
   * without a second LLM call. Per-agent toggle gating uses the row's
   * own agent_key, not the rule's.
   */
  focus_today: Array<{
    id: string;
    agent_key: string | null;
    day_part: string | null;
    severity: string | null;
    title: string;
    summary: string | null;
    body: string | null;
    metadata: Record<string, unknown>;
  }>;
}

const wbHydrationMorning: Eval = (_ctx, day) => {
  const m = day.wellbeing_metrics;
  if (!m?.profile?.waterTargetMl) return null;
  const pct = (m.today?.waterLoggedMl ?? 0) / m.profile.waterTargetMl;
  if (pct >= 0.25) return null;
  return {
    water_logged_ml: m.today.waterLoggedMl,
    water_target_ml: m.profile.waterTargetMl,
    glasses_target: m.profile.waterTargetGlasses,
    glasses_logged: m.today.waterLoggedGlasses,
  };
};

const wbCaloriesMidday: Eval = (_ctx, day) => {
  const m = day.wellbeing_metrics;
  if (!m?.profile?.calorieTargetKcal) return null;
  const pct = (m.today?.foodLoggedKcal ?? 0) / m.profile.calorieTargetKcal;
  if (pct >= 0.3) return null;
  return {
    food_logged_kcal: m.today.foodLoggedKcal,
    calorie_target_kcal: m.profile.calorieTargetKcal,
    headroom_kcal: Math.max(0, m.profile.calorieTargetKcal - (m.today.foodLoggedKcal ?? 0)),
  };
};

const wbActivityAfternoon: Eval = (_ctx, day) => {
  const m = day.wellbeing_metrics;
  if (!m) return null;
  if ((m.today?.activityLoggedKcal ?? 0) > 0) return null;
  return {
    activity_target_kcal: m.profile?.activityTargetKcal ?? null,
    activity_logged_kcal: 0,
  };
};

const wbMoodEvening: Eval = (_ctx, day) => {
  const m = day.wellbeing_metrics;
  if (!m) return null;
  if (m.today?.mood !== null && m.today?.mood !== undefined) return null;
  // Only notify if user actually logged something today (don't notify silent users)
  const anyActivity =
    (m.today?.waterLoggedMl ?? 0) > 0 ||
    (m.today?.foodLoggedKcal ?? 0) > 0 ||
    (m.today?.activityLoggedKcal ?? 0) > 0;
  if (!anyActivity) return null;
  return { has_activity: true };
};

const habitReminder: Eval = (ctx, day) => {
  const s = day.habit;
  if (!s || !s.routine) return null;
  if (s.completed_today) return null;
  if (!s.routine.scheduled_time) return null;
  const target = parseHMS(s.routine.scheduled_time);
  if (Math.abs(ctx.local_now_min - target) > 15) return null;
  return {
    routine_key: s.routine.routine_key,
    streak: s.streak,
    scheduled_time: s.routine.scheduled_time,
  };
};

const habitStreakSave: Eval = (_ctx, day) => {
  const s = day.habit;
  if (!s || !s.routine) return null;
  if (s.completed_today) return null;
  if (s.streak < 3) return null;
  return { streak: s.streak, routine_key: s.routine.routine_key };
};

/**
 * focus_action — the unified opportunistic dispatcher. Reads the day's
 * `ai_focused` insights and picks the one whose day_part window contains
 * the user's local time. Skips positive-severity rows and rows the
 * producer marked notify_eligible=false.
 */
const DAY_PART_WINDOWS: Record<string, [number, number]> = {
  morning: [0, 12 * 60],
  afternoon: [12 * 60, 18 * 60],
  evening: [18 * 60, 24 * 60],
};
const focusAction: Eval = (ctx, day) => {
  const slot = (Object.entries(DAY_PART_WINDOWS).find(
    ([, [s, e]]) => ctx.local_now_min >= s && ctx.local_now_min < e,
  ) ?? [null])[0] as string | null;
  if (!slot) return null;
  // Find an eligible row for this slot. Prefer attention severity, then neutral.
  const eligible = (day.focus_today ?? []).filter((row) => {
    if (row.severity === "positive") return false;
    const meta = row.metadata ?? {};
    if ((meta as { notify_eligible?: boolean }).notify_eligible === false) return false;
    if (!row.agent_key) return false;
    if (row.day_part && row.day_part !== slot) return false;
    return true;
  });
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => {
    const rank = (s: string | null) =>
      s === "attention" ? 0 : s === "neutral" ? 1 : 2;
    return rank(a.severity) - rank(b.severity);
  });
  const pick = eligible[0];
  return {
    source_insight_id: pick.id,
    agent_key: pick.agent_key,
    title: pick.title,
    body: pick.summary ?? pick.body ?? "",
    day_part: pick.day_part,
  };
};

const EVALUATORS: Record<string, Eval> = {
  wb_hydration_morning: wbHydrationMorning,
  wb_calories_midday: wbCaloriesMidday,
  wb_activity_afternoon: wbActivityAfternoon,
  wb_mood_evening: wbMoodEvening,
  habit_reminder: habitReminder,
  habit_streak_save: habitStreakSave,
  focus_action: focusAction,
};

const WB_RULE_KEYS = new Set([
  "wb_hydration_morning",
  "wb_calories_midday",
  "wb_activity_afternoon",
  "wb_mood_evening",
]);
const HABIT_RULE_KEYS = new Set(["habit_reminder", "habit_streak_save"]);
const FOCUS_RULE_KEYS = new Set(["focus_action"]);

/**
 * Load every row any enabled rule could possibly need, in a single
 * parallel burst. Replaces 4 wellbeing fetches + 3 habit fetches per user.
 */
async function loadDayContext(
  ctx: UserCtx,
  rules: NotificationRule[],
): Promise<DayContext> {
  const needsWb = rules.some((r) => WB_RULE_KEYS.has(r.rule_key));
  const needsHabit = rules.some((r) => HABIT_RULE_KEYS.has(r.rule_key));
  const needsFocus = rules.some((r) => FOCUS_RULE_KEYS.has(r.rule_key));

  const wbP = needsWb
    ? sb
        .from("agent_daily_metrics")
        .select("metrics")
        .eq("user_id", ctx.user_id)
        .eq("agent_key", "wellbeing_agent")
        .eq("log_date", ctx.local_date)
        .maybeSingle()
    : Promise.resolve({ data: null } as any);

  const habitRoutineP = needsHabit
    ? sb
        .from("agent_routines")
        .select("scheduled_time, routine_key, status")
        .eq("user_id", ctx.user_id)
        .eq("agent_key", "habit_agent")
        .eq("status", "active")
        .maybeSingle()
    : Promise.resolve({ data: null } as any);

  const habitTodayP = needsHabit
    ? sb
        .from("progress_logs")
        .select("answer")
        .eq("user_id", ctx.user_id)
        .eq("question_key", "prg_habit_completion")
        .eq("log_date", ctx.local_date)
        .maybeSingle()
    : Promise.resolve({ data: null } as any);

  const habitRecentP = needsHabit
    ? sb
        .from("progress_logs")
        .select("log_date, answer")
        .eq("user_id", ctx.user_id)
        .eq("question_key", "prg_habit_completion")
        .lt("log_date", ctx.local_date)
        .order("log_date", { ascending: false })
        .limit(30)
    : Promise.resolve({ data: [] } as any);

  const focusP = needsFocus
    ? sb
        .from("analytics_insights")
        .select("id, agent_key, day_part, severity, title, summary, body, metadata")
        .eq("user_id", ctx.user_id)
        .eq("organisation_id", ctx.organisation_id)
        .eq("insight_type", "ai_focused")
        .eq("status", "active")
        .eq("window_start", ctx.local_date)
        .order("created_at", { ascending: false })
    : Promise.resolve({ data: [] } as any);

  const [wbRes, habitRoutineRes, habitTodayRes, habitRecentRes, focusRes] = await Promise.all([
    wbP,
    habitRoutineP,
    habitTodayP,
    habitRecentP,
    focusP,
  ]);

  let habit: DayContext["habit"] = null;
  if (needsHabit && habitRoutineRes.data) {
    const routine = habitRoutineRes.data;
    const todayLog = habitTodayRes.data;
    const completed_today = !!todayLog?.answer && todayLog.answer !== false;
    const sorted = (habitRecentRes.data ?? []) as Array<{ log_date: string; answer: any }>;
    let streak = 0;
    const cursor = new Date(`${ctx.local_date}T00:00:00Z`);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    for (const row of sorted) {
      const expected = cursor.toISOString().slice(0, 10);
      if (row.log_date !== expected) break;
      if (!row.answer || row.answer === false) break;
      streak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    habit = { routine, completed_today, streak };
  }

  return {
    wellbeing_metrics: wbRes.data?.metrics ?? null,
    habit,
    focus_today: (focusRes.data ?? []) as DayContext["focus_today"],
  };
}

// ---------- LLM composer ----------
async function composeCopy(
  rule: NotificationRule,
  ctx: UserCtx,
  facts: Facts,
): Promise<{ title: string; body: string }> {
  // Focus actions arrive pre-composed by the analytics_focused agent — same
  // copy the Focus card shows. No second LLM call.
  if (rule.rule_key === "focus_action") {
    const title = String(facts.title ?? rule.default_title).slice(0, 80).trim();
    const body = String(facts.body ?? rule.default_body).slice(0, 140).trim();
    return {
      title: title || rule.default_title,
      body: body || rule.default_body,
    };
  }
  if (!LOVABLE_API_KEY) return { title: rule.default_title, body: rule.default_body };

  const sys =
    "You are Aria, a warm wellbeing companion. Write ONE push notification as JSON with keys title and body. " +
    "Title <=60 chars. Body <=120 chars. Second person, warm, supportive, no emojis, no exclamation marks, no medical claims. " +
    "Use the supplied facts; never invent numbers. Return ONLY valid JSON, no markdown.";
  const user = JSON.stringify({
    rule: rule.rule_key,
    user_name: ctx.first_name,
    facts,
    intent: rule.trigger_doc ?? rule.default_body,
  });

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`gateway ${res.status}`);
    const j = await res.json();
    const txt = j.choices?.[0]?.message?.content ?? "";
    const parsed = JSON.parse(txt);
    const title = String(parsed.title ?? "").slice(0, 80).trim();
    const body = String(parsed.body ?? "").slice(0, 140).trim();
    if (!title || !body) throw new Error("empty");
    return { title, body };
  } catch (err) {
    console.warn("[notification] compose fell back to default:", (err as Error).message);
    return { title: rule.default_title, body: rule.default_body };
  }
}

// ---------- main loop ----------
async function processUser(ctx: UserCtx, rules: NotificationRule[]) {
  // Daily caps (count delivered today)
  const { data: today } = await sb
    .from("notification_log")
    .select("rule_key, agent_key, status, created_at")
    .eq("user_id", ctx.user_id)
    .eq("local_date", ctx.local_date);
  const delivered = (today ?? []).filter((r: any) => r.status === "delivered");
  if (delivered.length >= ctx.global_cap) {
    return { user_id: ctx.user_id, skipped: "global_cap" };
  }
  const perAgent: Record<string, number> = {};
  let lastDeliveredMs = 0;
  const lastDeliveredByAgentMs: Record<string, number> = {};
  for (const r of delivered as any[]) {
    perAgent[r.agent_key] = (perAgent[r.agent_key] ?? 0) + 1;
    const ms = new Date(r.created_at).getTime();
    if (ms > lastDeliveredMs) lastDeliveredMs = ms;
    if (ms > (lastDeliveredByAgentMs[r.agent_key] ?? 0)) {
      lastDeliveredByAgentMs[r.agent_key] = ms;
    }
  }
  // 60-min spacing between any two notifications
  if (Date.now() - lastDeliveredMs < 60 * 60 * 1000) {
    return { user_id: ctx.user_id, skipped: "spacing_60min" };
  }
  const deliveredKeys = new Set(delivered.map((r: any) => r.rule_key));

  // Single-shot prefetch of everything any enabled rule could need (#1).
  const day = await loadDayContext(ctx, rules);

  const ranKeys: string[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    // In window?
    const start = parseHMS(rule.window_start);
    const end = parseHMS(rule.window_end);
    if (ctx.local_now_min < start || ctx.local_now_min > end) continue;
    // Per-rule dedup
    if (deliveredKeys.has(rule.rule_key)) continue;

    // Evaluate FIRST so focus_action can surface its source row's agent_key,
    // then gate per-agent toggle/cap/spacing on that agent.
    const evalFn = EVALUATORS[rule.rule_key];
    if (!evalFn) continue;
    let facts: Facts | null = null;
    try {
      facts = evalFn(ctx, day);
    } catch (err) {
      console.warn(`[notification] eval ${rule.rule_key} failed:`, (err as Error).message);
      continue;
    }
    if (!facts) continue;

    // Effective agent_key: source row's agent_key when the rule is the
    // focus_action dispatcher; otherwise the rule's own agent_key.
    const effectiveAgentKey =
      typeof facts.agent_key === "string" && facts.agent_key.length > 0
        ? (facts.agent_key as string)
        : rule.agent_key;

    // Per-agent enable toggle from user_preferences
    const prefKey = prefKeyForAgent(effectiveAgentKey);
    if (!prefKey) {
      console.warn(
        `[notification] unregistered_agent rule=${rule.rule_key} agent=${effectiveAgentKey} — add it to _shared/notification-agents.ts`,
      );
    }
    const togglePref = prefKey ? ctx.prefs[prefKey] : undefined;
    const enabled =
      togglePref === false
        ? false
        : togglePref === true
          ? true
          : defaultEnabledForAgent(effectiveAgentKey);
    if (!enabled) continue;
    // Per-agent cap
    if ((perAgent[effectiveAgentKey] ?? 0) >= ctx.per_agent_cap) continue;
    // Per-agent spacing: same agent must wait 90 min between notifications
    const lastAgentMs = lastDeliveredByAgentMs[effectiveAgentKey] ?? 0;
    if (lastAgentMs && Date.now() - lastAgentMs < 90 * 60 * 1000) continue;

    // Compose copy
    const { title, body } = await composeCopy(rule, ctx, facts);

    // Dispatch via shared notify.ts (push + in_app). Quiet hours are
    // enforced per-channel inside notify.ts.
    const channels: NotificationChannel[] = ["push", "in_app"];
    let notification_id: string | null = null;
    let status: "delivered" | "skipped" | "failed" = "skipped";
    let skip_reason: string | null = null;
    try {
      const out = await sendNotification(sb, {
        user_id: ctx.user_id,
        organisation_id: ctx.organisation_id,
        kind: "smart_notification",
        title,
        body,
        data: {
          rule_key: rule.rule_key,
          agent_key: effectiveAgentKey,
          source_insight_id: facts.source_insight_id ?? null,
          href: rule.rule_key === "focus_action" ? "/analytics" : "/home",
        },
        channels,
      });
      notification_id = out.notification_id;
      // If any channel delivered, count as delivered. If all skipped, mark skipped.
      const anyDelivered = out.deliveries.some((d) => d.status === "delivered");
      const allSkipped = out.deliveries.every((d) => d.status === "skipped");
      status = anyDelivered ? "delivered" : allSkipped ? "skipped" : "failed";
      if (!anyDelivered) {
        skip_reason = out.deliveries.map((d) => `${d.channel}:${d.error ?? d.status}`).join(",");
      }
    } catch (err) {
      status = "failed";
      skip_reason = (err as Error).message;
    }

    await sb.from("notification_log").insert({
      organisation_id: ctx.organisation_id,
      user_id: ctx.user_id,
      rule_key: rule.rule_key,
      agent_key: effectiveAgentKey,
      local_date: ctx.local_date,
      status,
      skip_reason,
      title,
      body,
      context_snapshot: facts,
      notification_id,
    });

    ranKeys.push(`${rule.rule_key}=${status}`);
    if (status === "delivered") {
      perAgent[effectiveAgentKey] = (perAgent[effectiveAgentKey] ?? 0) + 1;
      deliveredKeys.add(rule.rule_key);
      // Honour spacing across rules in the same pass
      lastDeliveredMs = Date.now();
      lastDeliveredByAgentMs[effectiveAgentKey] = Date.now();

      // Close the loop: stamp the source insight so the Focus card can
      // render a "Sent" chip and so dedup queries can skip already-sent
      // rows in future passes.
      if (rule.rule_key === "focus_action" && typeof facts.source_insight_id === "string") {
        try {
          const { data: srcRow } = await sb
            .from("analytics_insights")
            .select("metadata")
            .eq("id", facts.source_insight_id)
            .maybeSingle();
          const mergedMeta = {
            ...((srcRow?.metadata ?? {}) as Record<string, unknown>),
            notified_at: new Date().toISOString(),
            notified_channel: "push",
            notification_id,
          };
          await sb
            .from("analytics_insights")
            .update({ metadata: mergedMeta, updated_at: new Date().toISOString() })
            .eq("id", facts.source_insight_id);
        } catch (err) {
          console.warn(
            `[notification] failed to stamp notified_at on insight ${facts.source_insight_id}:`,
            (err as Error).message,
          );
        }
      }

      if (Object.values(perAgent).reduce((a, b) => a + b, 0) + delivered.length >= ctx.global_cap) {
        break;
      }
    }
  }

  return { user_id: ctx.user_id, ran: ranKeys };
}

async function loadUserCtx(userId: string): Promise<UserCtx | null> {
  const { data: prof } = await sb
    .from("user_profiles")
    .select("user_id, first_name, timezone")
    .eq("user_id", userId)
    .maybeSingle();
  if (!prof) return null;
  const tz =
    prof.timezone && isValidIanaTimezone(prof.timezone) ? prof.timezone : "UTC";

  // Single-tenant app: organisation_id lives on the organisations table,
  // not on user_profiles. Resolve the active org once per user.
  const { data: org } = await sb
    .from("organisations")
    .select("id")
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!org) return null;

  const { data: prefRows } = await sb
    .from("user_preferences")
    .select("question_key, answer")
    .eq("user_id", userId)
    .like("question_key", "app_notifications_%");
  const prefs: Record<string, unknown> = {};
  for (const r of (prefRows ?? []) as any[]) prefs[r.question_key] = r.answer;

  const caps = intensityCaps(prefs.app_notifications_intensity as string | null);
  return {
    user_id: userId,
    organisation_id: org.id,
    first_name: prof.first_name,
    timezone: tz,
    local_now_min: localNowMin(tz),
    local_date: todayIsoInZone(tz),
    intensity: caps.intensity,
    global_cap: caps.global_cap,
    per_agent_cap: caps.per_agent_cap,
    prefs,
  };
}

async function run(opts: { force?: boolean; userId?: string } = {}) {
  const { data: ruleRows, error: rulesErr } = await sb
    .from("notification_rules")
    .select("rule_key, agent_key, window_start, window_end, default_title, default_body, max_per_day, enabled, trigger_doc")
    .eq("enabled", true);
  if (rulesErr) throw new Error(rulesErr.message);
  const rules = (ruleRows ?? []) as NotificationRule[];
  if (rules.length === 0) return { ok: true, processed: 0, note: "no_rules" };

  // Determine candidate users.
  let userIds: string[] = [];
  if (opts.userId) {
    userIds = [opts.userId];
  } else {
    // Pull users with a recent profile (active in last 14d). Cheap LIMIT for safety.
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data: rows } = await sb
      .from("user_profiles")
      .select("user_id, updated_at")
      .gte("updated_at", since)
      .limit(500);
    userIds = (rows ?? []).map((r: any) => r.user_id);
  }

  const results: any[] = [];
  for (const uid of userIds) {
    try {
      const ctx = await loadUserCtx(uid);
      if (!ctx) continue;
      results.push(await processUser(ctx, rules));
    } catch (err) {
      console.error(`[notification] user ${uid} failed:`, (err as Error).message);
      results.push({ user_id: uid, error: (err as Error).message });
    }
  }
  return { ok: true, processed: results.length, results };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!checkCronSecret(req)) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
  let body: any = {};
  if (req.method === "POST") {
    body = await req.json().catch(() => ({}));
  }
  try {
    const result = await run({ force: !!body.force, userId: body.user_id });
    return new Response(JSON.stringify(result), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});