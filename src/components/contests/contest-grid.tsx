import type { ReactNode } from "react";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

/** Grid of contest cards with its loading, error and empty states. */
export function ContestGrid({ loading, error, onRetry, empty, children }: {
  loading: boolean;
  error?: Error;
  onRetry: () => void;
  empty: ReactNode;
  children: ReactNode[] | undefined;
}) {
  if (children?.length) return <div className={GRID}>{children}</div>;
  if (error) {
    return (
      <div role="alert">
        <EmptyState action={<Button variant="outline" disabled={loading} onClick={onRetry}>Reintentar</Button>}>
          No se han podido cargar los concursos.
        </EmptyState>
      </div>
    );
  }
  if (!children) {
    return (
      <div role="status" className={GRID}>
        <span className="sr-only">Cargando concursos…</span>
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
      </div>
    );
  }
  return empty;
}
