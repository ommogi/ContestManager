"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppNotification } from "@/lib/notifications";
import { getSupabase } from "@/lib/supabase";

/** Latest notifications of the signed-in user, kept up to date by Realtime. */
export function useNotifications(userId: string) {
  const [items, setItems] = useState<AppNotification[]>([]);

  useEffect(() => {
    const supabase = getSupabase();
    let current = true;

    const load = async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, type, title, body, payload, read, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) console.error("[notifications] load failed:", error.message);
      else if (current) setItems(data);
    };

    void load();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        ({ new: row }) => {
          const next = row as AppNotification;
          setItems((list) => (list.some((n) => n.id === next.id) ? list : [next, ...list]));
        },
      )
      .subscribe();

    // Whatever the socket missed while the tab was in the background.
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const markRead = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    setItems((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)));
    const { error } = await getSupabase().from("notifications").update({ read: true }).in("id", ids);
    if (error) console.error("[notifications] mark as read failed:", error.message);
  }, []);

  return { items, markRead };
}
