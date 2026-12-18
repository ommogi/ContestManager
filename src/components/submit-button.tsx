"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { ComponentProps } from "react";

/**
 * Botón de envío con el estado `loading` de Arc mientras se guarda: spinner en el sitio de la etiqueta,
 * el botón no cambia de ancho y sigue enfocable, pero ignora más pulsaciones (no hay envíos dobles).
 * `pendingText` se anuncia a lectores de pantalla.
 */
export function SubmitButton({
  children = "Guardar",
  pendingText = "Guardando…",
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & { children?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} {...props}>
      {children}
      <span className="sr-only" aria-live="polite">{pending ? pendingText : ""}</span>
    </Button>
  );
}
