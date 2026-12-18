"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { AuthHeading } from "@/components/auth/auth-heading";
import { DemoLogin } from "@/components/auth/demo-login";
import { Icon } from "@/components/icon";
import { CheckIcon } from "@/components/icons/check-icon";
import { EyeIcon } from "@/components/icons/eye-icon";
import { EyeOffIcon } from "@/components/icons/eye-off-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withReturnTo } from "@/lib/auth-redirect";
import { PASSWORD_RULES, passwordStrength, validateNewPassword } from "@/lib/password";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Mode = "login" | "register";
type Provider = "google" | "facebook";

const FIELD = "h-11 bg-background/60 px-3";
const LINK = "font-semibold text-foreground underline-offset-4 hover:underline";

export function LoginForm({ initialMode, returnTo }: { initialMode: Mode; returnTo: string }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState<Provider | null>(null);
  const ids = { email: useId(), password: useId(), confirm: useId(), terms: useId(), marketing: useId(), error: useId() };

  const registering = mode === "register";
  const callback = withReturnTo("/auth/callback", returnTo);

  function switchTo(next: Mode) {
    setMode(next);
    setError("");
  }

  async function login() {
    const { error: failure } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (failure) {
      setError(failure.message.includes("Invalid login") ? "Correo o contraseña incorrectos." : failure.message);
      return;
    }
    router.replace(callback);
  }

  async function register() {
    const problem = !acceptedTerms
      ? "Debes aceptar los términos y política de privacidad."
      : validateNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }

    const address = email.trim();
    const { data, error: failure } = await getSupabase().auth.signUp({
      email: address,
      password,
      options: { data: { marketing_consent: marketing } },
    });
    if (failure) {
      setError(
        failure.message.includes("already registered")
          ? "Este correo ya tiene una cuenta. Inicia sesión."
          : failure.message,
      );
      return;
    }
    // Supabase answers a sign-up for an existing email with 200 and a user that
    // has no identities (it does not reveal which emails are registered), so
    // this is the only signal that the account already exists.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      setMode("login");
      setError("Este correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.");
      return;
    }
    if (!data.session) {
      toast.success("¡Cuenta creada! Revisa tu correo para confirmarla.");
      return;
    }
    // Best effort, and with the token at hand: the session is seconds old.
    void fetch("/api/auth/welcome", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ email: address, first_name: null, marketing_consent: marketing }),
      keepalive: true,
    }).catch((cause) => console.error("[auth] welcome email failed:", cause));
    router.replace(callback);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await (registering ? register() : login());
    } finally {
      setLoading(false);
    }
  }

  async function signInWith(next: Provider) {
    setProvider(next);
    const { error: failure } = await getSupabase().auth.signInWithOAuth({
      provider: next,
      options: { redirectTo: window.location.origin + callback },
    });
    if (failure) {
      setProvider(null);
      toast.error(failure.message || "No se pudo iniciar sesión");
    }
  }

  const strength = passwordStrength(password);

  return (
    <div className="mx-auto max-w-md space-y-6">
      <AuthHeading title={registering ? "Crea tu cuenta" : "Inicia sesión en Contest Manager"}>
        {registering ? "¿Ya tienes cuenta? " : "¿No tienes cuenta? "}
        <button type="button" className={LINK} onClick={() => switchTo(registering ? "login" : "register")}>
          {registering ? "Inicia sesión" : "Regístrate"}
        </button>
      </AuthHeading>

      <div className="grid gap-3 sm:grid-cols-2">
        {(["google", "facebook"] as const).map((id) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            className="h-11 bg-background/60"
            disabled={provider !== null}
            onClick={() => void signInWith(id)}
          >
            {provider === id ? <LoaderCircle aria-hidden className="animate-spin" /> : <BrandMark provider={id} />}
            Entrar con {id === "google" ? "Google" : "Facebook"}
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />o<span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={ids.email}>Email</Label>
          <Input
            id={ids.email}
            type="email"
            required
            autoComplete="email"
            placeholder="alan.turing@example.com"
            className={FIELD}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor={ids.password}>Contraseña</Label>
            {!registering && (
              <Link href="/auth/reset-password" className="text-xs text-muted-foreground hover:text-foreground">
                ¿Olvidaste tu contraseña?
              </Link>
            )}
          </div>
          <PasswordInput
            id={ids.password}
            autoComplete={registering ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
          />
          {registering && password && (
            <div className="space-y-2 pt-1">
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full transition-[width] duration-300", strength.color)}
                  style={{ width: `${strength.percent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground" aria-live="polite">Seguridad: {strength.label}</p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {PASSWORD_RULES.map((rule) => {
                  const met = rule.test(password);
                  return (
                    <li key={rule.label} className={cn("flex items-center gap-1.5", met && "text-positive")}>
                      {met ? <Icon as={CheckIcon} size={12} trigger="manual" /> : <span aria-hidden className="w-3 text-center">·</span>}
                      {rule.label}
                      <span className="sr-only">{met ? "cumplido" : "pendiente"}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {registering && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={ids.confirm}>Confirmar contraseña</Label>
              <PasswordInput
                id={ids.confirm}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError("");
                }}
              />
            </div>
            <Consent id={ids.terms} checked={acceptedTerms} onChange={setAcceptedTerms}>
              Acepto los <LegalLinks />
            </Consent>
            <Consent id={ids.marketing} checked={marketing} onChange={setMarketing}>
              Acepto recibir correos sobre actualizaciones y novedades (opcional)
            </Consent>
          </>
        )}

        {error && (
          <p id={ids.error} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button
          type="submit"
          className="h-11 w-full"
          aria-describedby={error ? ids.error : undefined}
          disabled={loading || !email || !password || (registering && !confirm)}
        >
          {loading && <LoaderCircle aria-hidden className="animate-spin" />}
          {loading
            ? registering ? "Creando cuenta…" : "Ingresando…"
            : registering ? "Crear cuenta" : "Iniciar sesión"}
        </Button>

        {!registering && (
          <p className="text-center text-xs text-muted-foreground">
            Al iniciar sesión aceptas nuestros <LegalLinks />.
          </p>
        )}
      </form>

      {/* Inlined at build time: production bundles get neither the accounts nor the password. */}
      {process.env.NODE_ENV === "development" && (
        <DemoLogin
          onPick={(demoEmail, demoPassword) => {
            switchTo("login");
            setEmail(demoEmail);
            setPassword(demoPassword);
          }}
        />
      )}
    </div>
  );
}

function PasswordInput(props: ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input required placeholder="••••••••••••" {...props} type={visible ? "text" : "password"} className={cn(FIELD, "pr-11")} />
      <button
        type="button"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        onClick={() => setVisible(!visible)}
      >
        <Icon as={visible ? EyeOffIcon : EyeIcon} size={16} />
      </button>
    </div>
  );
}

function Consent({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-xs text-muted-foreground">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <label htmlFor={id} className="cursor-pointer">{children}</label>
    </div>
  );
}

function LegalLinks() {
  return (
    <>
      <Link href="/terms" className="underline hover:text-foreground">Términos de Servicio</Link> y la{" "}
      <Link href="/privacy" className="underline hover:text-foreground">Política de Privacidad</Link>
    </>
  );
}

function BrandMark({ provider }: { provider: Provider }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      {provider === "google" ? (
        <path fill="currentColor" d="M21.35 11.1H12v3.83h5.34c-.23 1.4-1.66 4.1-5.34 4.1-3.21 0-5.83-2.66-5.83-5.94S8.79 7.16 12 7.16c1.83 0 3.05.78 3.75 1.45l2.55-2.46C16.7 4.65 14.55 3.7 12 3.7 6.93 3.7 2.83 7.8 2.83 12.87S6.93 22.05 12 22.05c6.93 0 9.55-4.86 9.55-7.4 0-.5-.05-.88-.2-1.55z" />
      ) : (
        <path fill="#1877F2" d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      )}
    </svg>
  );
}
