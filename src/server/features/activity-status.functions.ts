import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ActivityStatus = {
  scheduledJobs: {
    name: string;
    schedule: string;
    lastRun: string | null;
    status: "active" | "inactive";
  }[];
  counts: {
    progressLogs: number;
    auditEvents: number;
    observations: number;
    insights: number;
    feedback: number;
  };
  generatedAt: string;
};

export const getActivityStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ActivityStatus> => {
    const { supabase } = context;

    const [progress, audit, obs, insights, feedback] = await Promise.all([
      supabase.from("progress_logs").select("id", { count: "exact", head: true }),
      supabase.from("audit_log").select("id", { count: "exact", head: true }),
      supabase.from("analytics_observations").select("id", { count: "exact", head: true }),
      supabase.from("analytics_insights").select("id", { count: "exact", head: true }),
      supabase.from("user_feedback").select("id", { count: "exact", head: true }),
    ]);

    return {
      // No pg_cron jobs are currently scheduled in this project. When jobs are
      // added, surface them here so the panel reflects reality.
      scheduledJobs: [],
      counts: {
        progressLogs: progress.count ?? 0,
        auditEvents: audit.count ?? 0,
        observations: obs.count ?? 0,
        insights: insights.count ?? 0,
        feedback: feedback.count ?? 0,
      },
      generatedAt: new Date().toISOString(),
    };
  });
