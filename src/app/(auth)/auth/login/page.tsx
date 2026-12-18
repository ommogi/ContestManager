import type { Metadata } from "next";
import { safeReturnTo } from "@/lib/auth-redirect";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function LoginPage({ searchParams }: PageProps<"/auth/login">) {
  const params = await searchParams;
  return (
    <LoginForm
      initialMode={first(params.mode) === "register" ? "register" : "login"}
      returnTo={safeReturnTo(first(params.returnTo))}
    />
  );
}
