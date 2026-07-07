/**
 * Per-user memory preference. Read/write `user_profiles.memory_enabled`.
 * When false the (future) memory pipeline must skip storing long-term
 * context for that user. Default is `true` (opt-out).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { throwSupabaseError } from "@/server/features/errors";

const setSchema = z.object({ enabled: z.boolean() });

export const getMemoryEnabled = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_profiles")
      .select("memory_enabled")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throwSupabaseError(error, "error");
    return { enabled: (data?.memory_enabled ?? true) as boolean };
  });

export const setMemoryEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => setSchema.parse(input))
  .handler(async ({ data, context }) => {
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    const { error } = await context.supabase
      .from("user_profiles")
      .upsert(
        { user_id: context.userId, email, memory_enabled: data.enabled },
        { onConflict: "user_id" },
      );
    if (error) throwSupabaseError(error, "error");
    return { enabled: data.enabled };
  });