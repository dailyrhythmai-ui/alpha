import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const RegisterInput = z.object({
  token: z.string().min(8).max(4096),
  // expo: Expo push token. apns: raw iOS token. fcm: raw Android (or iOS via Firebase). web: VAPID push subscription endpoint.
  provider: z.enum(["expo", "apns", "fcm", "web"]),
  platform: z.enum(["ios", "android", "web"]),
  app_version: z.string().max(64).optional().nullable(),
});

export const registerDeviceToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => RegisterInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Upsert by token: same physical device should map to one row.
    // If the token already exists for another user, reassign — the new
    // signed-in user owns the device now.
    const { data: existing } = await supabase
      .from("device_tokens")
      .select("id, user_id")
      .eq("token", data.token)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from("device_tokens")
        .update({
          user_id: userId,
          provider: data.provider,
          platform: data.platform,
          app_version: data.app_version ?? null,
          status: "active",
          last_seen_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (error) throw new Error(`device_tokens update failed: ${error.message}`);
      return { id: existing.id as string, action: "updated" as const };
    }

    const { data: inserted, error } = await supabase
      .from("device_tokens")
      .insert({
        user_id: userId,
        token: data.token,
        provider: data.provider,
        platform: data.platform,
        app_version: data.app_version ?? null,
        status: "active",
      })
      .select("id")
      .single();
    if (error) throw new Error(`device_tokens insert failed: ${error.message}`);
    return { id: inserted.id as string, action: "inserted" as const };
  });

const UnregisterInput = z.object({
  token: z.string().min(8).max(4096),
});

export const unregisterDeviceToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => UnregisterInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("device_tokens")
      .update({ status: "revoked" })
      .eq("user_id", userId)
      .eq("token", data.token);
    if (error) throw new Error(`device_tokens revoke failed: ${error.message}`);
    return { ok: true as const };
  });
