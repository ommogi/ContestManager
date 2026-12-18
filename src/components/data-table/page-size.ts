/**
 * Cuántas filas caben por página según el alto disponible. Sin React para poder probarlo.
 */

/** Filas mínimas por página aunque no quepan (el área de filas desplaza dentro de la tabla). */
export const MIN_ROWS_PER_PAGE = 5;

/** Tamaño de página cuando no se mide (móvil y tableta, donde la página desplaza con normalidad). */
export const DEFAULT_PAGE_SIZE = 25;

/** Alto de fila de reserva cuando aún no hay filas que medir (px). */
export const FALLBACK_ROW_HEIGHT = 45;

/**
 * Filas que caben en `available` px con filas de `rowHeight` px, entre `min` y `max`.
 * Un margen de 0,5 px absorbe el redondeo subpíxel de las medidas.
 */
export function rowsPerPage(available: number, rowHeight: number, { min = MIN_ROWS_PER_PAGE, max }: { min?: number; max?: number } = {}): number {
  const height = rowHeight > 0 && Number.isFinite(rowHeight) ? rowHeight : FALLBACK_ROW_HEIGHT;
  const fit = available > 0 && Number.isFinite(available) ? Math.floor((available + 0.5) / height) : 0;
  const size = Math.max(min, fit);
  return max && max > 0 ? Math.min(max, size) : size;
}

/** Página en la que cae, con el tamaño nuevo, la primera fila visible con el anterior. */
export function rescalePageIndex(pageIndex: number, oldSize: number, newSize: number): number {
  if (oldSize <= 0 || newSize <= 0 || pageIndex <= 0) return 0;
  return Math.floor((pageIndex * oldSize) / newSize);
}
