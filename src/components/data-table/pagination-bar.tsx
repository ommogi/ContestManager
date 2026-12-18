"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { ChevronLeftIcon } from "@/components/icons/chevron-left-icon";
import { ChevronRightIcon } from "@/components/icons/chevron-right-icon";

/** Barra «Página X de Y» con anterior/siguiente, al pie de la tabla. */
export function PaginationBar({ pageIndex, pageCount, onPrevious, onNext }: { pageIndex: number; pageCount: number; onPrevious: () => void; onNext: () => void }) {
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3 px-2 pt-2 text-sm text-muted-foreground md:px-5">
      <span className="tabular-nums">
        Página {pageIndex + 1} de {pageCount}
      </span>
      <div className="flex gap-1">
        <Button variant="outline" size="sm" onClick={onPrevious} disabled={pageIndex <= 0} aria-label="Página anterior">
          <Icon as={ChevronLeftIcon} size={15} /> <span className="max-sm:sr-only">Anterior</span>
        </Button>
        <Button variant="outline" size="sm" onClick={onNext} disabled={pageIndex >= pageCount - 1} aria-label="Página siguiente">
          <span className="max-sm:sr-only">Siguiente</span> <Icon as={ChevronRightIcon} size={15} />
        </Button>
      </div>
    </nav>
  );
}
