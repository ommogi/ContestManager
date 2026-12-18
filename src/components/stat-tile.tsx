"use client";

import { TextMorph } from "torph/react";
import { cn } from "@/lib/utils";

/** Cifra destacada con la piel de las KPI del Panel. El valor cambia con TextMorph. */
export function StatTile({
  label,
  value,
  hint,
  tone,
  className,
  valueProps,
  compact,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "warn" | "positive" | "muted";
  className?: string;
  /** Atributos extra para el valor (p. ej. data-testid). */
  valueProps?: Record<string, string | number>;
  /** Más bajo en escritorio, para páginas con tabla que deben caber sin desplazar. */
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col rounded-2xl border bg-card p-4 sm:p-5", compact && "lg:px-5 lg:py-3", className)}>
      <p className="truncate text-sm text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:mt-4 sm:text-3xl",
          compact && "lg:mt-1 lg:text-2xl",
          tone === "warn" && "text-amber-600 dark:text-amber-400",
          tone === "positive" && "text-positive",
          tone === "muted" && "text-muted-foreground",
        )}
        {...valueProps}
      >
        <TextMorph>{value}</TextMorph>
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}
