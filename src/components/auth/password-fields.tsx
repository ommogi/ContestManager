"use client";

import { useState, type ComponentProps } from "react";
import { Icon } from "@/components/icon";
import { CheckIcon } from "@/components/icons/check-icon";
import { EyeIcon } from "@/components/icons/eye-icon";
import { EyeOffIcon } from "@/components/icons/eye-off-icon";
import { Input } from "@/components/ui/input";
import { PASSWORD_RULES, passwordStrength } from "@/lib/password";
import { cn } from "@/lib/utils";

export function PasswordInput(props: ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input required placeholder="••••••••••••" {...props} type={visible ? "text" : "password"} className={"h-11 bg-background/60 pr-11 pl-3"} />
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

/** Strength bar and the rules a new password still has to meet. */
export function PasswordStrength({ value }: { value: string }) {
  const strength = passwordStrength(value);
  return (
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
          const met = rule.test(value);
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
  );
}
