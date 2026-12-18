import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Bloque de contenido del área de trabajo, con la misma piel que las tarjetas del Panel:
 * superficie un paso por encima del fondo, borde fino y radio amplio.
 */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  as: Tag = "section",
  fill,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Relleno del cuerpo. Por defecto deja aire para filas con hover (`px-3 pb-3`). */
  bodyClassName?: string;
  as?: "section" | "div";
  /**
   * En escritorio ocupa el alto que le deje su contenedor (ver `fillChain`) en vez de crecer con el
   * contenido; marca el bloque con `data-fill` para que los contenedores lo detecten.
   */
  fill?: boolean;
}) {
  const hasHeader = title || description || action;
  return (
    <Tag data-fill={fill || undefined} className={cn("flex min-w-0 flex-col rounded-2xl border bg-card", fill && "lg:min-h-0 lg:flex-1", className)}>
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-5 pb-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-medium">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={cn("flex-1", fill && "lg:min-h-0", bodyClassName ?? (hasHeader ? "px-3 pb-3" : "p-3"))}>{children}</div>
    </Tag>
  );
}

/** Fila de lista dentro de un Panel (mismo ritmo que las listas del Panel principal). */
export const rowClass = "flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm";
export const rowHoverClass = "transition-colors hover:bg-accent";

/** Estilos de tabla compartidos para que cobros, bonos y actividad se lean igual. */
export const table = {
  wrap: "relative -mx-3 -mb-3 overflow-x-auto",
  table: "w-full text-sm",
  head: "border-b text-left text-xs text-muted-foreground",
  th: "px-5 py-2.5 font-medium whitespace-nowrap",
  body: "divide-y",
  row: "transition-colors hover:bg-accent/50",
  td: "px-5 py-2.5",
};
