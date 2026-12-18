import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import { ChevronLeftIcon } from "@/components/icons/chevron-left-icon";
import { cn } from "@/lib/utils";

/** Cabecera de página con la misma escala tipográfica que el Panel. */
export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Enlace de vuelta a la lista de la que se viene. */
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-5 grid gap-2">
      {back && (
        <Link
          href={back.href}
          className="-ml-1 inline-flex w-fit items-center gap-1 rounded-md px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon as={ChevronLeftIcon} size={15} /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3 lg:pr-24">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-balance">{title}</h1>
          {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("grid justify-items-center gap-3 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground", className)}>
      <p className="max-w-prose text-pretty">{children}</p>
      {action}
    </div>
  );
}
