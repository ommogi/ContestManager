"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { afterSignIn } from "@/lib/auth-redirect";

/** Landing page of every sign-in. supabase-js has read the token in the URL by the time auth is ready. */
export function Callback({ returnTo }: { returnTo: string }) {
  const { ready, viewer } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    // Supabase reports a used or expired email link in the URL hash.
    const linkError = new URLSearchParams(window.location.hash.slice(1)).get("error_code");
    if (!viewer && linkError === "otp_expired") {
      toast.error("El enlace ha caducado o ya se ha usado. Pide uno nuevo.", { id: "link-expired" });
    }
    router.replace(afterSignIn(viewer, returnTo));
  }, [ready, returnTo, router, viewer]);

  return (
    <div role="status" className="flex flex-col items-center gap-4 py-8 text-muted-foreground">
      <LoaderCircle aria-hidden className="size-8 animate-spin" />
      <p className="text-sm">Verificando sesión…</p>
    </div>
  );
}
