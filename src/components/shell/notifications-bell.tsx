"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { BellRingIcon } from "@/components/icons/bell-ring-icon";
import { CircleCheckIcon } from "@/components/icons/circle-check-icon";
import type { AnimatedIconHandle } from "@/components/icons/types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError } from "@/lib/api";
import { invitationToken, notificationPath, timeAgo, type AppNotification } from "@/lib/notifications";
import { cn } from "@/lib/utils";

type Props = { items: AppNotification[]; markRead: (ids: string[]) => Promise<void> };

export function NotificationsBell({ items, markRead }: Props) {
  const [open, setOpen] = useState(false);
  const iconRef = useRef<AnimatedIconHandle>(null);
  const unread = items.filter((n) => !n.read);

  const list = (rows: AppNotification[], empty: string) =>
    rows.length ? (
      <ul className="max-h-[min(26rem,65dvh)] overflow-y-auto py-1">
        {rows.map((n) => (
          <Row key={n.id} notification={n} markRead={markRead} onNavigate={() => setOpen(false)} />
        ))}
      </ul>
    ) : (
      <p className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
        <Icon as={CircleCheckIcon} size={24} />
        {empty}
      </p>
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread.length ? `Notificaciones (${unread.length} sin leer)` : "Notificaciones"}
          onPointerEnter={() => iconRef.current?.startAnimation()}
          className="relative grid size-9 place-items-center rounded-full transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Icon ref={iconRef} as={BellRingIcon} size={19} trigger="manual" />
          {unread.length > 0 && (
            <span
              aria-hidden
              className="absolute top-0.5 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] leading-none font-semibold text-white tabular-nums ring-2 ring-background"
            >
              {unread.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex h-12 items-center justify-between gap-2 border-b px-4">
          <p className="text-sm font-semibold">Notificaciones</p>
          {unread.length > 0 && (
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => void markRead(unread.map((n) => n.id))}>
              Marcar todas leídas
            </Button>
          )}
        </div>
        <Tabs defaultValue="unread" className="gap-0">
          <div className="border-b px-3 py-2">
            <TabsList className="w-full">
              <TabsTrigger value="unread">Nuevas</TabsTrigger>
              <TabsTrigger value="all">Todas</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="unread">{list(unread, "No tienes notificaciones nuevas.")}</TabsContent>
          <TabsContent value="all">{list(items, "No tienes notificaciones.")}</TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}

function Row({ notification: n, markRead, onNavigate }: { notification: AppNotification; markRead: Props["markRead"]; onNavigate: () => void }) {
  const [busy, setBusy] = useState(false);
  const token = invitationToken(n);
  const path = notificationPath(n);

  async function respond(action: "accept" | "reject") {
    if (!token) return;
    setBusy(true);
    try {
      await api(`/api/invitations/${encodeURIComponent(token)}/respond`, { method: "POST", body: { action } });
      toast.success(action === "accept" ? "Invitación aceptada" : "Invitación rechazada");
      void markRead([n.id]);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.statusMessage : "No se pudo procesar la respuesta");
    } finally {
      setBusy(false);
    }
  }

  const content = (
    <>
      <span className="flex items-center gap-1.5 text-sm font-medium">
        {n.title}
        {!n.read && <span role="img" aria-label="Sin leer" className="size-1.5 shrink-0 rounded-full bg-primary" />}
      </span>
      <span className="block text-sm text-pretty text-muted-foreground">{n.body}</span>
      <span className="block pt-0.5 text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
    </>
  );
  const row = "block w-full px-4 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";
  const read = () => {
    if (!n.read) void markRead([n.id]);
  };

  return (
    <li>
      {path ? (
        <Link href={path} className={row} onClick={() => { read(); onNavigate(); }}>{content}</Link>
      ) : token && !n.read ? (
        <div className={cn(row, "hover:bg-transparent")}>{content}</div>
      ) : (
        <button type="button" className={row} onClick={read}>{content}</button>
      )}
      {token && !n.read && (
        <div className="flex gap-2 px-4 pt-1 pb-2">
          <Button size="sm" disabled={busy} onClick={() => void respond("accept")}>Aceptar</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void respond("reject")}>Rechazar</Button>
        </div>
      )}
    </li>
  );
}
