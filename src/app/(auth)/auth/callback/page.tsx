import type { Metadata } from "next";
import { safeReturnTo } from "@/lib/auth-redirect";
import { Callback } from "./callback";

export const metadata: Metadata = { title: "Verificando sesión" };

export default async function CallbackPage({ searchParams }: PageProps<"/auth/callback">) {
  const { returnTo } = await searchParams;
  return <Callback returnTo={safeReturnTo(Array.isArray(returnTo) ? returnTo[0] : returnTo)} />;
}
