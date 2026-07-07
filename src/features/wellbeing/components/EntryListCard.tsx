/**
 * Mobile-first editable card for one of the three rings (hydration /
 * nutrition / activity) on the Progress page.
 *
 * - Hydration renders as a wrap of glass chips on a faint time-of-day
 *   axis. Tap a chip → `HydrationEntryPopover` (amount stepper + delete).
 * - Nutrition / activity render as content rows with an inline trash
 *   button. Tap trash to delete; to change an entry, delete and re-add
 *   via the bottom tile (the add sheet supports custom time + AI estimate).
 *
 * Past dates are read-only (`readOnly` prop) — chips/rows render but
 * tap is disabled.
 */
import { useState } from "react";
import { Plus, Droplet, Utensils, Activity, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useWellbeingToday } from "../hooks/useWellbeingToday";
import {
  useWellbeingEntries,
  type RingKind,
  type WellbeingEntry,
} from "../hooks/useWellbeingEntries";
import { LogMealSheet } from "./LogMealSheet";
import { LogActivitySheet } from "./LogActivitySheet";
import { HydrationEntryPopover } from "./HydrationEntryPopover";
import { AddHydrationAtPopover } from "./AddHydrationAtPopover";
import { DayToneRow } from "./DayToneRow";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { logWellbeingEntry } from "@/server/features/wellbeing/log.functions";
import { deleteAgentTextEntry } from "@/server/features/wellbeing/agent-entry.functions";
import { notifyDataChanged } from "@/lib/events";

interface Props {
  kind: RingKind;
  logDate: string;
  readOnly?: boolean;
  /**
   * Auto-derived tone (good/okay/bad) for this pillar, computed from
   * logged quantities vs. target by the analytics pipeline. Rendered as
   * a read-only badge — there is no tap-to-override for now (mirrors
   * how the Mood tally is fully derived from tapped mood tags).
   */
  derivedStatus?: "good" | "okay" | "bad" | null;
}

const KIND_META: Record<
  RingKind,
  {
    label: string;
    icon: typeof Droplet;
    unit: string;
    addLabel: string;
  }
> = {
  hydration: {
    label: "Hydration",
    icon: Droplet,
    unit: "glasses",
    addLabel: "Add glass",
  },
  nutrition: {
    label: "Nutrition",
    icon: Utensils,
    unit: "kcal",
    addLabel: "Add meal",
  },
  activity: {
    label: "Activity",
    icon: Activity,
    unit: "kcal",
    addLabel: "Add activity",
  },
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** Fraction (0–1) across the 24h day for an ISO timestamp, in local time. */
function dayFraction(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.min(1, Math.max(0, (d.getHours() * 60 + d.getMinutes()) / (24 * 60)));
}

export function EntryListCard({
  kind,
  logDate,
  readOnly = false,
  derivedStatus = null,
}: Props) {
  const meta = KIND_META[kind];
  const Icon = meta.icon;
  const { data: entriesData, refresh } = useWellbeingEntries(logDate);
  const { data: today } = useWellbeingToday();

  const ring = entriesData[kind];
  const target =
    kind === "hydration"
      ? (today?.profile.waterTargetGlasses ?? 8)
      : kind === "nutrition"
        ? (today?.profile.calorieTargetKcal ?? 2000)
        : (today?.profile.activityTargetKcal ?? 200);
  // `ring.total` already includes BOTH structured rows AND Aria/Ellen's
  // free-text rows (their AI-estimated kcal/glasses), so it matches the
  // Home Wellbeing card by construction.
  const headerTotal = ring.total;
  const totalDisplay =
    kind === "hydration"
      ? `${headerTotal} / ${target} ${meta.unit}`
      : `${Math.round(headerTotal).toLocaleString()} / ${Math.round(target).toLocaleString()} ${meta.unit}`;

  const [mealOpen, setMealOpen] = useState(false);
  const [actOpen, setActOpen] = useState(false);
  const [openChipId, setOpenChipId] = useState<string | null>(null);

  function openAdd() {
    // Hydration uses an inline popover trigger (see HydrationBody) — this
    // handler only fires for nutrition / activity sheets.
    if (kind === "nutrition") {
      setMealOpen(true);
      return;
    }
    setActOpen(true);
  }

  async function deleteRow(entry: WellbeingEntry) {
    try {
      if (isAgentRow(entry)) {
        await callAuthedServerFn(
          deleteAgentTextEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { entryId: entry.id } },
        );
      } else {
        await callAuthedServerFn(
          logWellbeingEntry as unknown as (a?: unknown) => Promise<unknown>,
          { data: { kind, op: "delete", entryId: entry.id } },
        );
      }
      notifyDataChanged({ source: "wellbeing", kind });
      toast.success("Removed");
      void refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete");
    }
  }

  return (
    <div className="glass-card overflow-hidden">
      {/* Header: icon + label on the left, total chip on the right. */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="text-[13px] font-semibold leading-tight text-foreground">
            {meta.label}
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-border/40 bg-foreground/5 px-2.5 py-1 text-[11px] font-medium tabular-nums text-foreground/80">
          {totalDisplay}
        </span>
      </div>

      {kind === "hydration" ? (
        <HydrationBody
          entries={ring.entries}
          readOnly={readOnly}
          logDate={logDate}
          openChipId={openChipId}
          setOpenChipId={setOpenChipId}
          onChanged={() => {
            void refresh();
          }}
        />
      ) : (
        <RowsBody
          kind={kind}
          entries={ring.entries}
          readOnly={readOnly}
          addLabel={meta.addLabel}
          onAdd={openAdd}
          onRowDelete={deleteRow}
        />
      )}

      {kind === "nutrition" ? (
        <LogMealSheet
          open={mealOpen}
          onOpenChange={(o) => {
            setMealOpen(o);
            if (!o) {
              void refresh();
            }
          }}
          logDate={logDate}
        />
      ) : null}
      {kind === "activity" ? (
        <LogActivitySheet
          open={actOpen}
          onOpenChange={(o) => {
            setActOpen(o);
            if (!o) {
              void refresh();
            }
          }}
          logDate={logDate}
        />
      ) : null}

      {/* Auto-derived day tone (read-only). Shared with the Mood card. */}
      <DayToneRow mode="derived" value={derivedStatus} category={kind} />
    </div>
  );
}

/* ---------------------------- hydration body ---------------------------- */

function HydrationBody({
  entries,
  readOnly,
  logDate,
  openChipId,
  setOpenChipId,
  onChanged,
}: {
  entries: WellbeingEntry[];
  readOnly: boolean;
  logDate: string;
  openChipId: string | null;
  setOpenChipId: (id: string | null) => void;
  onChanged: () => void;
}) {
  const sorted = entries.slice().sort((a, b) => a.at.localeCompare(b.at));
  const [addOpen, setAddOpen] = useState(false);

  if (sorted.length === 0) {
    return (
      <div className="px-4 pb-4 pt-1">
        {readOnly ? (
          <p className="text-[12px] text-muted-foreground">No glasses on this day.</p>
        ) : (
          <AddHydrationAtPopover
            open={addOpen}
            onOpenChange={setAddOpen}
            logDate={logDate}
            onSaved={onChanged}
            trigger={
              <button
                type="button"
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-primary/40 px-3 py-2.5 text-[13px] font-medium text-primary transition active:scale-[0.99] hover:bg-primary/10"
              >
                <Plus className="h-3.5 w-3.5" />
                Add glass
              </button>
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 border-t border-border/30 px-4 py-3">
      {/* Chips */}
      <div className="flex flex-wrap gap-1.5">
        {sorted.map((entry) => {
          const time = formatTime(entry.at);
          const chip = (
            <button
              type="button"
              disabled={readOnly}
              onClick={() => setOpenChipId(entry.id)}
              className="group flex flex-col items-center gap-0.5 rounded-2xl border border-primary/30 bg-primary/10 px-2 py-1.5 text-primary transition active:scale-[0.94] hover:bg-primary/20 disabled:cursor-default disabled:opacity-70 disabled:active:scale-100"
            >
              <Droplet className="h-3.5 w-3.5" />
              <span className="text-[10px] font-medium tabular-nums leading-none text-foreground/70">
                {time}
              </span>
            </button>
          );
          if (readOnly) return <span key={entry.id}>{chip}</span>;
          return (
            <HydrationEntryPopover
              key={entry.id}
              entry={entry}
              trigger={chip}
              open={openChipId === entry.id}
              onOpenChange={(o) => setOpenChipId(o ? entry.id : null)}
              onChanged={onChanged}
            />
          );
        })}
        {!readOnly ? (
          <AddHydrationAtPopover
            open={addOpen}
            onOpenChange={setAddOpen}
            logDate={logDate}
            onSaved={onChanged}
            trigger={
              <button
                type="button"
                aria-label="Add glass"
                className="flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-dashed border-primary/40 text-primary transition active:scale-[0.94] hover:bg-primary/10"
              >
                <Plus className="h-4 w-4" />
              </button>
            }
          />
        ) : null}
      </div>

      {/* Time-of-day axis */}
      <TimeAxis entries={sorted} />
    </div>
  );
}

function TimeAxis({ entries }: { entries: WellbeingEntry[] }) {
  return (
    <div>
      <div className="relative h-3">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border/50" />
        {entries.map((e) => (
          <span
            key={e.id}
            className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
            style={{ left: `${dayFraction(e.at) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] font-medium uppercase tracking-wider text-muted-foreground/60">
        <span>6a</span>
        <span>12p</span>
        <span>6p</span>
        <span>12a</span>
      </div>
    </div>
  );
}

/* ----------------------------- rows body -------------------------------- */

function RowsBody({
  kind,
  entries,
  readOnly,
  addLabel,
  onAdd,
  onRowDelete,
}: {
  kind: Exclude<RingKind, "hydration">;
  entries: WellbeingEntry[];
  readOnly: boolean;
  addLabel: string;
  onAdd: () => void;
  onRowDelete: (entry: WellbeingEntry) => void;
}) {
  const sorted = entries.slice().sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="border-t border-border/30">
      {sorted.length === 0 ? (
        <div className="px-4 py-3">
          {readOnly ? (
            <p className="text-[12px] text-muted-foreground">No entries on this day.</p>
          ) : (
            <AddTile label={addLabel} onClick={onAdd} />
          )}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border/30">
            {sorted.map((entry) => (
              <li key={entry.id}>
                <div className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <div className="truncate text-[13px] font-medium text-foreground">
                        {entryName(kind, entry)}
                      </div>
                      {isAgentRow(entry) ? <SourceBadge entry={entry} /> : null}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {rowSubLine(kind, entry)}
                    </div>
                  </div>
                  {!readOnly ? (
                    <button
                      type="button"
                      onClick={() => onRowDelete(entry)}
                      aria-label="Delete entry"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/40 bg-foreground/5 text-muted-foreground transition active:scale-[0.94] hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <span className="inline-flex min-w-[68px] shrink-0 justify-end rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary">
                    {Math.round(entry.amount).toLocaleString()} kcal
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {!readOnly ? (
            <div className="px-4 py-3">
              <AddTile label={addLabel} onClick={onAdd} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function entryName(kind: Exclude<RingKind, "hydration">, entry: WellbeingEntry): string {
  const note = entry.note?.trim();
  if (note) return note;
  const label = entry.label?.trim();
  if (label) return label;
  const metaLabel =
    entry.meta && typeof entry.meta.label === "string" ? entry.meta.label.trim() : null;
  if (metaLabel) return metaLabel;
  const metaName = entry.meta && typeof entry.meta.name === "string" ? entry.meta.name : null;
  if (metaName) return metaName;
  return kind === "nutrition" ? "Meal" : "Activity";
}

function rowSubLine(kind: Exclude<RingKind, "hydration">, entry: WellbeingEntry): string {
  const time = formatTime(entry.at);
  if (kind === "activity") {
    const minutes =
      entry.meta && typeof entry.meta.minutes === "number" ? entry.meta.minutes : null;
    return [time, minutes ? `${minutes} min` : null].filter(Boolean).join(" · ");
  }
  return time;
}

/** True for rows that came from an agent free-text log (Aria / Ellen). */
function isAgentRow(entry: WellbeingEntry): boolean {
  return Boolean(
    entry.meta && (entry.meta as { row_kind?: string }).row_kind === "agent_text",
  );
}

function SourceBadge({ entry }: { entry: WellbeingEntry }) {
  const src = (entry.meta as { source?: string } | null)?.source ?? "aria";
  const label = src === "ellen" ? "Ellen" : src === "manual" ? "Manual" : "Aria";
  return (
    <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-primary">
      {label}
    </span>
  );
}

/* ----------------------------- add tile --------------------------------- */

function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-primary/40 px-3 py-2.5 text-[13px] font-medium text-primary transition active:scale-[0.99] hover:bg-primary/10"
    >
      <Plus className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
