import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({ component: ResetPasswordPage });
function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const isRecovery = useMemo(
    () => typeof window !== "undefined" && window.location.hash.includes("type=recovery"),
    [],
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setMessage("Unable to update password.");
    else {
      setMessage("Password updated.");
      navigate({ to: "/home" });
    }
  }
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 text-center">
        <h1 className="text-xl font-semibold">Set a new password</h1>
        {!isRecovery && (
          <p className="text-xs text-muted-foreground">
            Open this page from the recovery link in your email.
          </p>
        )}
        <Input
          type="password"
          minLength={6}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          className="h-12 rounded-2xl"
        />
        <Button className="h-12 w-full rounded-full">Update password</Button>
        {message && <p className="text-xs text-muted-foreground">{message}</p>}
      </form>
    </main>
  );
}
