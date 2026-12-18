import { Blobatar } from "@blobatar/react";
import { cn } from "@/lib/utils";

// Avatares generados con blobatar: la misma semilla da siempre la misma figura, sin fotos ni peticiones.
// Se dibujan como <img> con un data: URI calculado igual en servidor y cliente, así que no hay
// diferencias de hidratación. El fondo usa tokens (bg-muted) para verse bien en claro y oscuro.

type Props = {
  /** Identificador estable (id de usuario, participante o jurado). */
  seed: string;
  /** Lado en píxeles. */
  size?: number;
  /** Si se indica, el avatar se anuncia con este texto; si no, es decorativo. */
  label?: string;
  className?: string;
};

function Frame({ size, label, className, children }: Omit<Props, "seed"> & { children: React.ReactNode }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-1 ring-border/70", className)}
      style={{ width: size, height: size }}
    >
      {children}
    </span>
  );
}

export function UserAvatar({ seed, size = 32, label, className }: Props) {
  return (
    <Frame size={size} label={label} className={className}>
      <Blobatar name={seed} alt="" draggable={false} className="size-full select-none" />
    </Frame>
  );
}
