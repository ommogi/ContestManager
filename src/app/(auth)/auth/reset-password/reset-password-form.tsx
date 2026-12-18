"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { Icon } from "@/components/icon";
import { ChevronLeftIcon } from "@/components/icons/chevron-left-icon";
import { MailIcon } from "@/components/icons/mail-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NEW_PASSWORD, withReturnTo } from "@/lib/auth-redirect";
import { getSupabase } from "@/lib/supabase";

export function ResetPasswordForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setStatus("sending");
    const { error: failure } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + withReturnTo("/auth/callback", NEW_PASSWORD),
    });
    setStatus(failure ? "idle" : "sent");
    if (failure) setError(failure.message);
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <Link href="/auth/login" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <Icon as={ChevronLeftIcon} size={14} /> Volver al login
      </Link>
      <AuthHeading title="Recuperar contraseña">
        <p className="max-w-xs">Introduce tu correo y te enviaremos un enlace para restablecer tu contraseña.</p>
      </AuthHeading>

      {status === "sent" ? (
        <div role="status" className="flex flex-col items-center gap-3 rounded-xl border bg-card/60 p-6 text-center">
          <Icon as={MailIcon} size={36} className="text-positive" />
          <p className="text-sm font-medium">Correo enviado</p>
          <p className="text-xs text-muted-foreground">
            Revisa tu bandeja de entrada (y spam) para el enlace de recuperación.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={id}>Email</Label>
            <Input
              id={id}
              type="email"
              required
              autoComplete="email"
              placeholder="alan.turing@example.com"
              className="h-11 bg-background/60 px-3"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11 w-full" disabled={status === "sending" || !email.trim()}>
            {status === "sending" && <LoaderCircle aria-hidden className="animate-spin" />}
            {status === "sending" ? "Enviando…" : "Enviar enlace de recuperación"}
          </Button>
        </form>
      )}
    </div>
  );
}
