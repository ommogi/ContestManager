"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { AuthHeading } from "@/components/auth/auth-heading";
import { useAuth } from "@/components/auth/auth-provider";
import { PasswordInput, PasswordStrength } from "@/components/auth/password-fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { afterSignIn } from "@/lib/auth-redirect";
import { validateNewPassword } from "@/lib/password";
import { getSupabase } from "@/lib/supabase";

export function NewPasswordForm() {
  const router = useRouter();
  const { session, viewer } = useAuth();
  const ids = { password: useId(), confirm: useId(), error: useId() };
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateNewPassword(password, confirm);
    setError(problem ?? "");
    if (problem) return;

    setSaving(true);
    const { error: failure } = await getSupabase().auth.updateUser({ password });
    setSaving(false);
    if (failure) {
      setError(
        failure.code === "same_password"
          ? "La contraseña nueva tiene que ser distinta de la anterior."
          : failure.message,
      );
      return;
    }
    toast.success("Contraseña actualizada");
    router.replace(afterSignIn(viewer, ""));
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <AuthHeading title="Nueva contraseña">
        <p>
          Para la cuenta <span className="text-foreground">{session?.user.email}</span>
        </p>
      </AuthHeading>
      <form onSubmit={submit} className="space-y-4">
        {/* Tells password managers which account they are updating. */}
        <input type="email" name="username" autoComplete="username" value={session?.user.email ?? ""} readOnly hidden />
        <div className="space-y-1.5">
          <Label htmlFor={ids.password}>Contraseña nueva</Label>
          <PasswordInput id={ids.password} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {password && <PasswordStrength value={password} />}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={ids.confirm}>Confirmar contraseña</Label>
          <PasswordInput id={ids.confirm} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p id={ids.error} role="alert" className="text-sm text-destructive">{error}</p>}
        <Button
          type="submit"
          className="h-11 w-full"
          aria-describedby={error ? ids.error : undefined}
          disabled={saving || !password || !confirm}
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {saving ? "Guardando…" : "Guardar contraseña"}
        </Button>
      </form>
    </div>
  );
}
