import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { dispatchAgentRemindersNowFn } from "@/server/features/agent/agent.functions";

type Routine = {
  id: string;
  user_id: string;
  agent_key: string;
  routine_key: string;
  context: string;
  context_key: string | null;
  channel: string;
  phone_number: string | null;
  scheduled_time: string | null;
  timezone: string | null;
  status: string;
  created_at: string;
};

type Run = {
  id: string;
  channel: string;
  status: string;
  provider: string | null;
  error: string | null;
  dispatched_at: string | null;
  scheduled_for: string;
};

export const Route = createFileRoute("/admin/support")({
  component: AdminSupportPage,
});

function AdminSupportPage() {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const [{ data: r }, { data: rr }] = await Promise.all([
      supabase
        .from("agent_routines")
        .select(
          "id, user_id, agent_key, routine_key, context, context_key, channel, phone_number, scheduled_time, timezone, status, created_at",
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("agent_routine_runs")
        .select("id, channel, status, provider, error, dispatched_at, scheduled_for")
        .order("scheduled_for", { ascending: false })
        .limit(25),
    ]);
    setRoutines((r ?? []) as unknown as Routine[]);
    setRuns((rr ?? []) as unknown as Run[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function dispatchNow() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await dispatchAgentRemindersNowFn();
      setMsg(`Dispatched ${res.dispatched} routine(s), ${res.delivered} delivered.`);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-baseline justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Support agent</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Routines, reminder dispatch, and cross-domain analytics for the support agent.
          </p>
        </div>
        <Link to="/admin" className="text-xs text-muted-foreground underline">
          ← Admin
        </Link>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={dispatchNow}
          disabled={busy}
          className="rounded-xl border border-border/40 bg-card px-3 py-2 text-xs hover:bg-muted disabled:opacity-50"
        >
          Dispatch my reminders now
        </button>
        {msg ? <span className="self-center text-xs text-muted-foreground">{msg}</span> : null}
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Routines ({routines.length})</h2>
        <div className="overflow-hidden rounded-2xl border border-border/40">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Routine</th>
                <th className="px-3 py-2 text-left">Topic key</th>
                <th className="px-3 py-2 text-left">Channel</th>
                <th className="px-3 py-2 text-left">Time</th>
                <th className="px-3 py-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {routines.map((r) => (
                <tr key={r.id} className="border-t border-border/30">
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.routine_key}</div>
                    <div className="text-muted-foreground">
                      {r.agent_key} · {r.context}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.context_key ?? ","}</td>
                  <td className="px-3 py-2">
                    {r.channel}
                    {r.phone_number ? ` · ${r.phone_number}` : ""}
                  </td>
                  <td className="px-3 py-2">
                    {r.scheduled_time ?? ","} {r.timezone ?? "UTC"}
                  </td>
                  <td className="px-3 py-2">{r.status}</td>
                </tr>
              ))}
              {routines.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-center text-muted-foreground" colSpan={5}>
                    No routines yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Recent reminder runs</h2>
        <div className="overflow-hidden rounded-2xl border border-border/40">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">When</th>
                <th className="px-3 py-2 text-left">Channel</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Detail</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-t border-border/30">
                  <td className="px-3 py-2 tabular-nums">
                    {(r.dispatched_at ?? r.scheduled_for).slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="px-3 py-2">{r.channel}</td>
                  <td className="px-3 py-2">{r.status}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.error ?? r.provider ?? ""}</td>
                </tr>
              ))}
              {runs.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-center text-muted-foreground" colSpan={4}>
                    No runs yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
