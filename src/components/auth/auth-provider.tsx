"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isPublicPath, redirectFor, type Viewer } from "@/lib/auth-redirect";
import { getSupabase } from "@/lib/supabase";
import { clearApiCache } from "@/lib/use-api";
import type { Organization, Profile } from "~~/types";

type Account = { userId: string; profile: Profile | null; organization: Organization | null };

type AuthState = {
  /** False until we know who is visiting. */
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  organization: Organization | null;
  viewer: Viewer;
  /** Reads profile and organization again, e.g. after onboarding or settings. */
  reload: () => Promise<void>;
  signOut: (scope?: "global" | "local" | "others") => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

async function loadAccount(userId: string): Promise<Account> {
  const supabase = getSupabase();
  const [profile, organization] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("organizations").select("*").eq("owner_id", userId).maybeSingle(),
  ]);
  // An account that could not be read is not an account without a profile:
  // treating it as one would send people back through onboarding.
  const error = profile.error ?? organization.error;
  if (error) throw error;
  return { userId, profile: profile.data, organization: organization.data };
}

/** Session, profile and organization of the visitor, and the redirects that depend on them. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined: not known yet.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const userId = session?.user.id;

  useEffect(() => {
    // Nothing is awaited in here: supabase-js holds its lock during the callback
    // and any query made from it would wait forever.
    const { data } = getSupabase().auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next) void getSupabase().realtime.setAuth(next.access_token);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async (id: string) => {
    try {
      const next = await loadAccount(id);
      setAccount(next);
      setFailed(false);
    } catch (error) {
      console.error("[auth] could not load the account:", error);
      setFailed(true);
    }
  }, []);

  // What one account loaded is not for the next one to see.
  useEffect(() => clearApiCache, [userId]);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    loadAccount(userId).then(
      (next) => {
        if (!current) return;
        setAccount(next);
        setFailed(false);
      },
      (error) => {
        if (!current) return;
        console.error("[auth] could not load the account:", error);
        setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [userId]);

  const value = useMemo<AuthState>(() => {
    const mine = account && account.userId === userId ? account : null;
    const isOrgOwner = mine?.profile?.account_type === "org_owner";
    return {
      ready: session === null || (!!session && !!mine),
      session: session ?? null,
      profile: mine?.profile ?? null,
      organization: mine?.organization ?? null,
      viewer: mine
        ? { isOrgOwner, needsOnboarding: !mine.profile?.full_name || (isOrgOwner && !mine.organization) }
        : null,
      reload: async () => {
        if (userId) await load(userId);
      },
      signOut: async (scope) => {
        await getSupabase().auth.signOut(scope ? { scope } : undefined);
      },
    };
  }, [account, load, session, userId]);

  return (
    <AuthContext.Provider value={value}>
      <RouteGuard failed={failed && !value.ready}>{children}</RouteGuard>
    </AuthContext.Provider>
  );
}

function RouteGuard({ failed, children }: { failed: boolean; children: ReactNode }) {
  const { ready, viewer, reload, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = isPublicPath(pathname);

  useEffect(() => {
    if (!ready) return;
    const target = redirectFor(pathname, window.location.search, viewer);
    if (target) router.replace(target);
  }, [pathname, ready, router, viewer]);

  // Public pages are rendered right away, on the server too.
  if (isPublic) return children;
  if (failed) {
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-muted-foreground">No se pudo cargar tu cuenta. Comprueba tu conexión.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void signOut("local")}>Cerrar sesión</Button>
          <Button onClick={() => void reload()}>Reintentar</Button>
        </div>
      </div>
    );
  }
  if (!ready || redirectFor(pathname, "", viewer)) {
    return (
      <div role="status" className="flex min-h-dvh items-center justify-center text-muted-foreground">
        <LoaderCircle aria-hidden className="size-6 animate-spin" />
        <span className="sr-only">Cargando…</span>
      </div>
    );
  }
  return children;
}
