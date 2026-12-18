"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";

// Temporary: stands in for the screens still to be ported. Removed with the last one.
export default function PendingPage() {
  const pathname = usePathname();
  const { profile, session, viewer, signOut } = useAuth();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">Pantalla pendiente de migrar</h1>
      <p className="text-sm text-muted-foreground">
        <code>{pathname}</code> todavía no existe en la versión React.
      </p>
      {session && (
        <>
          <p className="text-sm">
            Sesión iniciada: {profile?.full_name ?? session.user.email} ({viewer?.isOrgOwner ? "organización" : "participante o jurado"})
          </p>
          <Button variant="outline" onClick={() => void signOut()}>Cerrar sesión</Button>
        </>
      )}
    </main>
  );
}
