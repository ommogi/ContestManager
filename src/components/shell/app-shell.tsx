"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { AppNav } from "@/components/shell/app-nav";
import { NotificationsBell } from "@/components/shell/notifications-bell";
import { useNotifications } from "@/components/shell/use-notifications";
import { ThemeToggle } from "@/components/theme-toggle";

/** Sidebar and top actions around the app's pages. Without a complete account there is nothing to navigate. */
export function AppShell({ defaultCollapsed, children }: { defaultCollapsed: boolean; children: ReactNode }) {
  const { session, viewer } = useAuth();
  if (!session || !viewer || viewer.needsOnboarding) return children;
  return <Shell key={session.user.id} userId={session.user.id} defaultCollapsed={defaultCollapsed}>{children}</Shell>;
}

function Shell({ userId, defaultCollapsed, children }: { userId: string; defaultCollapsed: boolean; children: ReactNode }) {
  const notifications = useNotifications(userId);
  const actions = (
    <div className="flex items-center gap-1">
      <NotificationsBell {...notifications} />
      <ThemeToggle />
    </div>
  );
  return (
    // On desktop the sidebar is the frame and the content a card inside it, with its own scroll.
    <div className="flex min-h-dvh flex-col bg-sidebar lg:h-dvh lg:flex-row lg:overflow-hidden">
      <AppNav defaultCollapsed={defaultCollapsed} mobileActions={actions} />
      <main className="relative flex min-w-0 flex-1 flex-col bg-background lg:my-2 lg:mr-2 lg:overflow-hidden lg:rounded-2xl lg:border">
        <div className="min-h-0 flex-1 px-4 py-5 sm:px-6 lg:relative lg:overflow-y-auto lg:px-8 lg:py-6">
          <div className="absolute top-5 right-6 z-20 hidden lg:block">{actions}</div>
          {children}
        </div>
      </main>
    </div>
  );
}
