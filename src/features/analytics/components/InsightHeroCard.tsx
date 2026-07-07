import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ProgressRing } from "@/design-system";
import { Eye, Lightbulb, TrendingUp, Sun, CloudSun, Moon } from "lucide-react";
import type { AnalyticsInsight } from "../types";
import { scopeOf, sanitizeInsightText, type InsightScope } from "../insightView";
import { WeeklyInsightCard } from "./WeeklyInsightCard";
import { ExplainPanel } from "./ExplainPanel";

type TabId = InsightScope;
type TimeOfDay = "morning" | "afternoon" | "evening";

const TAB_DESCRIPTIONS: Record<TabId, string> = {
  focus:
    "Focus insights surface three times a day (morning, afternoon, evening) to highlight what is shaping your rhythm right now. Keep logging to unlock them.",
  daily:
    "Daily insights arrive each evening at 8pm, summarizing your day's patterns, energy drivers, and what to carry forward. Keep logging to unlock them.",
  weekly:
    "Your weekly recap unlocks every Friday at midnight and stays through the weekend. On Monday it moves into Past Insights.",
};

const EXPANDED_TITLES: Record<TabId, string> = {
  focus: "Focused Insights",
  daily: "Daily Insights",
  weekly: "Weekly Insights",
};

const TAB_CONFIG: { id: TabId; label: string; icon: typeof Eye }[] = [
  { id: "focus", label: "Focus", icon: Eye },
  { id: "daily", label: "Daily", icon: Lightbulb },
  { id: "weekly", label: "Weekly", icon: TrendingUp },
];

const TIME_BLOCKS: { id: TimeOfDay; label: string; icon: typeof Sun }[] = [
  { id: "morning", label: "Morning", icon: Sun },
  { id: "afternoon", label: "Afternoon", icon: CloudSun },
  { id: "evening", label: "Evening", icon: Moon },
];

const SEEN_KEY_PREFIX = "analytics:insight:lastSeen:";

/* ── Helpers ── */

function getTimeOfDay(d: Date = new Date()): TimeOfDay {
  const h = d.getHours();
  if (h >= 6 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  if (h >= 18) return "evening";
  return "morning";
}

function useCurrentTimeOfDay(): TimeOfDay {
  const [tod, setTod] = useState<TimeOfDay>("morning");
  useEffect(() => {
    setTod(getTimeOfDay());
    const id = setInterval(() => setTod(getTimeOfDay()), 60_000);
    return () => clearInterval(id);
  }, []);
  return tod;
}

function getNextFocusTime(): Date {
  const now = new Date();
  // Always count down to the next local 6:00 AM — the moment a fresh
  // Morning + Afternoon + Evening focus trio is generated for the day.
  const t = new Date(now);
  t.setHours(6, 0, 0, 0);
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
  return t;
}

function getNextDailyTime(): Date {
  const now = new Date();
  const t = new Date(now);
  t.setHours(20, 0, 0, 0);
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
  return t;
}

function getNextWeeklyTime(): Date {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 1=Mon, … 5=Fri, 6=Sat
  const t = new Date(now);
  t.setHours(0, 0, 0, 0);
  // Always count down to the NEXT Friday 00:00 local — the moment a brand
  // new weekly recap unlocks. On Fri–Sun the current recap is still visible
  // (handled separately by isWeeklyRecapUnlocked), but the countdown label
  // means "next NEW insight", so it must target next Friday, not Monday's
  // archive moment.
  // Mon(1)→4, Tue(2)→3, Wed(3)→2, Thu(4)→1, Fri(5)→7, Sat(6)→6, Sun(0)→5
  const daysUntilFriday = (5 - day + 7) % 7 || 7;
  t.setDate(now.getDate() + daysUntilFriday);
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 7);
  return t;
}

/** Weekly recap is hidden until Friday 00:00 local. Mon–Thu = still building. */
function isWeeklyRecapUnlocked(now: Date = new Date()): boolean {
  const day = now.getDay(); // 0=Sun..6=Sat
  return day === 0 || day === 5 || day === 6;
}

function useIsWeeklyUnlocked(): boolean {
  const [unlocked, setUnlocked] = useState<boolean>(() => isWeeklyRecapUnlocked());
  useEffect(() => {
    setUnlocked(isWeeklyRecapUnlocked());
    const id = setInterval(() => setUnlocked(isWeeklyRecapUnlocked()), 60_000);
    return () => clearInterval(id);
  }, []);
  return unlocked;
}

function useInsightCountdown(tab: TabId) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);

  return useMemo(() => {
    const target =
      tab === "focus"
        ? getNextFocusTime()
        : tab === "daily"
          ? getNextDailyTime()
          : getNextWeeklyTime();
    const ms = Math.max(0, target.getTime() - now);
    const totalMs =
      tab === "focus"
        ? 24 * 60 * 60 * 1000
        : tab === "daily"
          ? 24 * 60 * 60 * 1000
          : 7 * 24 * 60 * 60 * 1000;
    const progress = Math.max(0, Math.min(1, 1 - ms / totalMs));
    const days = Math.floor(ms / (1000 * 60 * 60 * 24));
    const hours = Math.floor((ms % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((ms % (1000 * 60)) / 1000);
    return { days, hours, mins, secs, progress };
  }, [tab, now]);
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isFresh(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t < 24 * 60 * 60 * 1000;
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function sortNewest(a: AnalyticsInsight, b: AnalyticsInsight) {
  return (b.window_end ?? b.created_at).localeCompare(a.window_end ?? a.created_at);
}

/**
 * Split in-scope insights for a tab into:
 *  - `hero`: AI-authored rows ONLY (`ai_focused` / `ai_daily` / `ai_weekly`).
 *    These are the structured recaps that drive the featured card.
 *  - `raw`: every other in-scope row — deterministic correlations / trends /
 *    patterns / etc. — rendered at the bottom of the drawer for auditing.
 */
const AI_TYPE_BY_TAB: Record<TabId, string> = {
  focus: "ai_focused",
  daily: "ai_daily",
  weekly: "ai_weekly",
};

function pickForTab(
  insights: AnalyticsInsight[],
  tab: TabId,
): { hero: AnalyticsInsight[]; raw: AnalyticsInsight[] } {
  const inScope = insights.filter((i) => scopeOf(i.insight_type) === tab);
  const aiType = AI_TYPE_BY_TAB[tab];
  const hero = inScope.filter((i) => i.insight_type === aiType).sort(sortNewest);
  const raw = inScope.filter((i) => i.insight_type !== aiType).sort(sortNewest);
  return { hero, raw };
}

/** Block (morning/afternoon/evening) → pillar keys that make sense in that window. */
const BLOCK_PILLAR_PREFIXES: Record<TimeOfDay, string[]> = {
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

function isPillarAllowedForBlock(analyticsKey: string | undefined | null, block: TimeOfDay): boolean {
  if (!analyticsKey) return true;
  const allowed = BLOCK_PILLAR_PREFIXES[block];
  return allowed.some((p) => analyticsKey === p || analyticsKey.startsWith(`${p}.`) || analyticsKey.startsWith(`${p}_`));
}

/* ── Main ── */

interface Props {
  insights: AnalyticsInsight[];
}

export function InsightHeroCard({ insights }: Props) {
  const split = useMemo(
    () => ({
      focus: pickForTab(insights, "focus"),
      daily: pickForTab(insights, "daily"),
      weekly: pickForTab(insights, "weekly"),
    }),
    [insights],
  );
  // Hero filter only — drives the "newest insight" featured card.
  const byTab = useMemo(
    () => ({
      focus: split.focus.hero,
      daily: split.daily.hero,
      weekly: split.weekly.hero,
    }),
    [split],
  );

  const currentTimeOfDay = useCurrentTimeOfDay();

  // User-selected block on the Focus tab. Defaults to the current wall-clock
  // block and auto-advances as the clock rolls past noon / 6pm UNTIL the user
  // taps a block themselves — then their pick sticks.
  const [selectedBlock, setSelectedBlock] = useState<TimeOfDay>(currentTimeOfDay);
  const userPickedBlockRef = useRef(false);
  useEffect(() => {
    if (!userPickedBlockRef.current) setSelectedBlock(currentTimeOfDay);
  }, [currentTimeOfDay]);

  // localStorage "last seen" → unread state
  const [lastSeen, setLastSeen] = useState<Record<TabId, string | null>>({
    focus: null,
    daily: null,
    weekly: null,
  });
  useEffect(() => {
    try {
      setLastSeen({
        focus: localStorage.getItem(`${SEEN_KEY_PREFIX}focus`),
        daily: localStorage.getItem(`${SEEN_KEY_PREFIX}daily`),
        weekly: localStorage.getItem(`${SEEN_KEY_PREFIX}weekly`),
      });
    } catch {
      /* ignore */
    }
  }, []);

  const unread = useMemo(() => {
    const isUnread = (i: AnalyticsInsight, seenIso: string | null) => {
      if (!isFresh(i.created_at)) return false;
      const seenT = seenIso ? new Date(seenIso).getTime() : 0;
      return new Date(i.created_at).getTime() > seenT;
    };
    return {
      focus: byTab.focus.some((i) => isUnread(i, lastSeen.focus)),
      daily: byTab.daily.some((i) => isUnread(i, lastSeen.daily)),
      weekly: byTab.weekly.some((i) => isUnread(i, lastSeen.weekly)),
    };
  }, [byTab, lastSeen]);

  const initialTab: TabId = useMemo(() => {
    if (byTab.focus.length > 0) return "focus";
    const candidates: TabId[] = ["daily", "weekly"];
    const withContent = candidates.filter((t) => byTab[t].length > 0);
    if (withContent.length === 0) return "focus";
    withContent.sort((a, b) =>
      (byTab[b][0].created_at ?? "").localeCompare(byTab[a][0].created_at ?? ""),
    );
    return withContent[0];
  }, [byTab]);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [expanded, setExpanded] = useState(false);

  const countdown = useInsightCountdown(tab);
  const weeklyUnlocked = useIsWeeklyUnlocked();

  const markSeen = (id: TabId) => {
    try {
      const newest = byTab[id][0]?.created_at;
      if (newest) {
        localStorage.setItem(`${SEEN_KEY_PREFIX}${id}`, newest);
        setLastSeen((prev) => ({ ...prev, [id]: newest }));
      }
    } catch {
      /* ignore */
    }
  };

  const onSelectTab = (id: TabId) => {
    setTab(id);
    setExpanded(false);
    markSeen(id);
  };

  const today = todayISO();
  const focusBlockState = (block: TimeOfDay): "empty" | "read" | "unread" => {
    const hit = byTab.focus.find((i) => {
      // Prefer the engine-set day_part; fall back to time-of-day from created_at
      // for older AI rows that pre-date the day_part fanout.
      const dp = (i as { day_part?: string | null }).day_part ?? null;
      const winMatch = (i.window_start ?? "").slice(0, 10) === today;
      if (dp) return winMatch && dp === block;
      const iso = i.created_at;
      if (!iso) return false;
      const d = new Date(iso);
      const dayMatch =
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` ===
        today;
      return dayMatch && getTimeOfDay(d) === block;
    });
    if (!hit) return "empty";
    const seenT = lastSeen.focus ? new Date(lastSeen.focus).getTime() : 0;
    return new Date(hit.created_at).getTime() > seenT ? "unread" : "read";
  };

  // Weekly recap is hidden Mon–Thu until Friday 00:00 local — treat as empty.
  const list =
    tab === "weekly" && !weeklyUnlocked ? ([] as typeof byTab.weekly) : byTab[tab];
  const featured = list[0] ?? null;
  const blockLabel =
    selectedBlock.charAt(0).toUpperCase() + selectedBlock.slice(1);

  const focusForBlock: AnalyticsInsight | null = useMemo(() => {
    // Only AI-generated focused rows are real user-facing actions. The
    // deterministic `focused` rows are raw classification echoes ("Current
    // sleep quality: Bad") and shouldn't surface as the hero recommendation.
    const candidates = byTab.focus; // already AI-only via pickForTab
    const hit = candidates.find((i) => {
      const dp = (i as { day_part?: string | null }).day_part ?? null;
      const winMatch = (i.window_start ?? "").slice(0, 10) === today;
      if (dp) {
        if (!(winMatch && dp === selectedBlock)) return false;
      } else {
        const iso = i.created_at;
        if (!iso) return false;
        const d = new Date(iso);
        const dayMatch =
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` ===
          today;
        if (!(dayMatch && getTimeOfDay(d) === selectedBlock)) return false;
      }
      // Safety: hide focus rows whose pillar doesn't belong in this window
      // (e.g. an "afternoon" gap-slot fallback that picked sleep).
      if (selectedBlock !== "evening") {
        const t = `${i.title ?? ""} ${i.summary ?? ""}`.toLowerCase();
        if (/\b(sleep|wind[\s-]?down|lights\s*out|bedtime)\b/.test(t)) return false;
      }
      const meta = (i.metadata ?? {}) as Record<string, unknown>;
      const ak = typeof meta.analytics_key === "string" ? meta.analytics_key : undefined;
      if (ak) return isPillarAllowedForBlock(ak, selectedBlock);
      return true;
    });
    return hit ?? null;
  }, [byTab.focus, today, selectedBlock]);

  // "Has insight" = there's real content to reveal in the drawer for the
  // active tab right now. Focus needs an `ai_focused` row matching the
  // current time block; daily/weekly need any insight in their scope.
  const hasInsight = tab === "focus" ? Boolean(focusForBlock) : list.length > 0;
  const isNew = unread[tab] && hasInsight;

  const toggleExpanded = () => {
    setExpanded((v) => {
      const next = !v;
      if (next) markSeen(tab);
      return next;
    });
  };

  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expanded || !cardRef.current) return;
    const el = cardRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) setExpanded(false);
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <motion.article
      ref={cardRef}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 }}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[hsl(220,80%,45%)] via-[hsl(30,90%,55%)] to-[hsl(25,95%,50%)]"
    >
      <div className="relative overflow-hidden rounded-2xl bg-background/10 p-5 backdrop-blur-xl">
        <h3 className="mb-3 font-display text-xl font-semibold text-white">Insights</h3>

        {/* Tabs */}
        <div className="mb-3 flex items-stretch overflow-hidden rounded-lg bg-white/5">
          {TAB_CONFIG.map((t, idx) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={`relative flex flex-1 items-center justify-center gap-1.5 py-2 text-[10px] font-medium transition-all ${
                  active
                    ? "bg-white/15 text-white"
                    : "text-white/40 hover:bg-white/10 hover:text-white/60"
                } ${idx > 0 ? "border-l border-white/5" : ""}`}
              >
                <Icon className="h-3 w-3" />
                {t.label}
                {unread[t.id] ? (
                  <span className="absolute right-2 top-1 h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
          {(["focus", "daily", "weekly"] as const).map((t) => (
            <div
              key={t}
              className={`transition-opacity duration-200 ${
                t === tab ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
              }`}
            >
              <div className="space-y-3">
                {(() => {
                  // Collapsed body is always the tab description so users
                  // know what each tab will show. Real insights live behind
                  // the "View insight" pull-down below.
                  return (
                    <p className="text-[11px] leading-relaxed text-white/55">
                      {TAB_DESCRIPTIONS[t]}
                    </p>
                  );
                })()}

                {/* Focus-only time-of-day row */}
                <div className="h-5">
                  {t === "focus" ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {TIME_BLOCKS.map((b) => {
                          const state = focusBlockState(b.id);
                          const dotClass =
                            state === "empty"
                              ? "bg-white/15"
                              : state === "unread"
                                ? "bg-red-400"
                                : "bg-success";
                          const isSelected = b.id === selectedBlock;
                          const isNow = b.id === currentTimeOfDay;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={(e) => {
                                e.stopPropagation();
                                userPickedBlockRef.current = true;
                                setSelectedBlock(b.id);
                                markSeen("focus");
                              }}
                              className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors ${
                                isSelected
                                  ? "bg-white/15"
                                  : "hover:bg-white/10"
                              }`}
                            >
                              <div
                                className={`h-2 w-2 rounded-full ${dotClass} ${
                                  isNow ? "ring-1 ring-baby-blue" : ""
                                }`}
                              />
                              <span
                                className={`text-[9px] ${
                                  isSelected ? "font-medium text-white/80" : "text-white/40"
                                }`}
                              >
                                {b.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <div className="h-2 w-2 rounded-full bg-success" />
                          <span className="text-[9px] text-white/40">Read</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="h-2 w-2 rounded-full bg-red-400" />
                          <span className="text-[9px] text-white/40">Unread</span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Countdown row, always visible on active tab */}
                {t === tab ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ProgressRing
                        value={countdown.progress * 100}
                        size={36}
                        strokeWidth={3}
                        variant="onDark"
                      />
                      <p className="text-[11px] text-white/50">
                        {t === "focus" ? "Next set in" : "Next insight in"}
                      </p>
                    </div>
                    <span className="text-[13px] font-semibold tabular-nums text-white">
                      {t === "focus" ? (
                        <>
                          {countdown.hours > 0 && `${countdown.hours}h `}
                          {String(countdown.mins).padStart(2, "0")}m{" "}
                          {String(countdown.secs).padStart(2, "0")}s
                        </>
                      ) : t === "weekly" ? (
                        <>
                          {countdown.days > 0 && `${countdown.days}d `}
                          {countdown.hours}h {String(countdown.mins).padStart(2, "0")}m
                        </>
                      ) : (
                        <>
                          {countdown.hours}h {String(countdown.mins).padStart(2, "0")}m
                        </>
                      )}
                    </span>
                  </div>
                ) : null}

                {/* Pull-down trigger, the actual insight lives in the drawer below */}
                {t === tab ? (
                  <button
                    type="button"
                    disabled={!hasInsight}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!hasInsight) return;
                      markSeen(t);
                      toggleExpanded();
                    }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-1.5 transition-all ${
                      hasInsight
                        ? `cursor-pointer border-white/10 bg-white/10 text-white hover:bg-white/15 ${
                            isNew ? "animate-pulse" : ""
                          }`
                        : "cursor-not-allowed border-white/5 bg-white/5 text-white/40"
                    }`}
                  >
                    <span className="text-xs font-semibold">
                      {hasInsight
                        ? expanded
                          ? "Hide insight"
                          : isNew
                            ? "New insight"
                            : "View insight"
                        : t === "focus"
                          ? `No ${blockLabel.toLowerCase()} insight yet`
                          : "No insight yet"}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {/* Background orbs */}
        <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-baby-blue/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-8 -left-8 h-20 w-20 rounded-full bg-teal/10 blur-2xl" />

        {/* Drawer */}
        <AnimatePresence>
          {expanded ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              <div
                className="mt-3 cursor-pointer border-t border-white/10 px-1 pt-3"
                onClick={toggleExpanded}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <h4 className="text-[10px] font-medium uppercase tracking-wider text-white/50">
                    {tab === "focus"
                      ? `${EXPANDED_TITLES.focus} · ${blockLabel}`
                      : EXPANDED_TITLES[tab]}
                  </h4>
                  {(() => {
                    const shown = tab === "focus" ? focusForBlock : featured;
                    if (!shown) return null;
                    const meta = (shown.metadata ?? {}) as { notified_at?: unknown };
                    const wasSent =
                      tab === "focus" && typeof meta.notified_at === "string" && meta.notified_at.length > 0;
                    return (
                      <span className="flex items-center gap-1.5 text-[9px] text-white/35">
                        {wasSent ? (
                          <span className="rounded-full bg-success/20 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-success">
                            Sent ✓
                          </span>
                        ) : null}
                        {relativeTime(shown.created_at)}
                      </span>
                    );
                  })()}
                </div>

                <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const shown = tab === "focus" ? focusForBlock : featured;
                    if (shown) {
                      if (tab === "weekly") {
                        return <WeeklyInsightCard insight={shown} variant="light" />;
                      }
                      // Explainability contract: Focus / Daily insight prose
                      // is owned by <ExplainPanel> reading from analytics_insights
                      // (body / summary / evidence). The card never invents prose.
                      return (
                        <div className="text-white/80 [&_p]:text-xs [&_p]:leading-relaxed [&_h4]:text-white/60 [&_h4]:text-[10px]">
                          <p className="mb-1.5 text-xs font-semibold leading-snug text-white">
                            {sanitizeInsightText(shown.title) || "Latest insight"}
                          </p>
                          <ExplainPanel
                            insight={shown}
                            emptyState={
                              tab === "focus"
                                ? `Keep logging today to unlock a richer ${blockLabel.toLowerCase()} focus.`
                                : "Keep logging today and the recap will fill in."
                            }
                          />
                        </div>
                      );
                    }
                    if (tab === "focus") {
                      return (
                        <p className="text-xs leading-relaxed text-white/65">
                          <span className="font-semibold text-white">
                            No {blockLabel.toLowerCase()} focus yet.
                          </span>{" "}
                          {TAB_DESCRIPTIONS.focus}
                        </p>
                      );
                    }
                    return (
                    <p className="text-[10px] italic leading-relaxed text-white/45">
                      Keep logging consistently to unlock insights.
                    </p>
                    );
                  })()}

                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}
