"use client";

import { Zap } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEMO_PASSWORD, DEMO_USERS } from "~~/shared/demo-users";

/** Fills the login with a demo account. Development only: see where it is rendered. */
export function DemoLogin({ onPick }: { onPick: (email: string, password: string) => void }) {
  return (
    <div className="space-y-2 rounded-xl border border-dashed bg-card/40 p-3">
      <p id="demo-login-label" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Zap aria-hidden className="size-3.5 text-amber-400" />
        Acceso rápido: usuarios de demo
      </p>
      <Select onValueChange={(email) => onPick(email, DEMO_PASSWORD)}>
        <SelectTrigger aria-labelledby="demo-login-label" className="w-full bg-background/60 data-[size=default]:h-9">
          <SelectValue placeholder="Selecciona un usuario…" />
        </SelectTrigger>
        {/* Rendered in a portal, outside the dark access layout. */}
        <SelectContent position="popper" className="dark">
          {DEMO_USERS.map((user) => (
            <SelectItem key={user.email} value={user.email}>
              {user.label}
              <span className="text-xs text-muted-foreground">{user.sublabel}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
