"use client";

import { useDeferredValue, useEffect, useId, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TextMorph } from "torph/react";
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type PaginationState,
  type RowData,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormDatePicker } from "@/components/form-date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { Icon } from "@/components/icon";
import { SearchIcon } from "@/components/icons/search-icon";
import { FilterIcon } from "@/components/icons/filter-icon";
import { CloseIcon } from "@/components/icons/close-icon";
import { ChevronUpIcon } from "@/components/icons/chevron-up-icon";
import { ChevronDownIcon } from "@/components/icons/chevron-down-icon";
import { ChevronsUpDownIcon } from "@/components/icons/chevrons-up-down-icon";
import { Ellipsis } from "lucide-react";
import {
  activeFilterCount,
  emptyFilters,
  filterKeys,
  inDateRange,
  matchesBoolean,
  matchesWords,
  mergeQueryString,
  normalizeText,
  ownedKeys,
  parseTableQuery,
  serializeTableQuery,
  type FilterSpec,
  type FilterValues,
} from "./query";
import { DEFAULT_PAGE_SIZE } from "./page-size";
import { PaginationBar } from "./pagination-bar";
import { useAutoPageSize } from "./use-auto-page-size";

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

type FilterBase = {
  /** Clave en la URL; por defecto, el id de la columna. */
  key?: string;
  /** Etiqueta del control; por defecto, la cabecera de la columna. */
  label?: string;
};

export type DataTableFilter<T> =
  | (FilterBase & {
      kind: "text";
      placeholder?: string;
      inputMode?: "tel" | "email" | "numeric";
      /** Texto de la fila con el que se compara (sin tildes, palabra a palabra). */
      value?: (row: T) => string | null | undefined;
      /** Comparación propia (p. ej. teléfonos por dígitos). */
      match?: (row: T, value: string) => boolean;
    })
  | (FilterBase & {
      kind: "select";
      options: { value: string; label: string }[];
      /** Valor de la fila que debe coincidir con la opción elegida. */
      value?: (row: T) => string | null | undefined;
      match?: (row: T, value: string) => boolean;
      /** Texto de la opción «sin filtro». */
      allLabel?: string;
    })
  | (FilterBase & {
      kind: "boolean";
      value: (row: T) => boolean;
      trueLabel?: string;
      falseLabel?: string;
    })
  | (FilterBase & {
      kind: "dateRange";
      /** Día local de la fila (YYYY-MM-DD). */
      value: (row: T) => string | null | undefined;
    });

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Valor para ordenar; si falta (y no hay `sortFn`), la columna no se ordena. */
  sortValue?: (row: T) => string | number | boolean | null | undefined;
  sortFn?: (a: T, b: T) => number;
  sortDescFirst?: boolean;
  filter?: DataTableFilter<T>;
  /** Clases para la cabecera y las celdas (p. ej. ocultar en paneles estrechos). */
  className?: string;
  align?: "right";
  /**
   * Papel en la vista de tarjetas (móvil): `title` va arriba y sin etiqueta (por defecto la primera
   * columna), `plain` sin etiqueta, `hidden` no se muestra.
   */
  card?: "title" | "plain" | "hidden";
};

export type DataTableAction = {
  label: string;
  icon?: Parameters<typeof Icon>[0]["as"];
  destructive?: boolean;
  disabled?: boolean;
  /** Navega a una URL. */
  href?: string;
  /** Acción directa sin diálogo. */
  onSelect?: () => void;
  /** Diálogo controlado (FormDialog o ConfirmAction con `open`/`onOpenChange`). */
  dialog?: (props: { open: boolean; onOpenChange: (open: boolean) => void }) => ReactNode;
};

export type MobileSort = { value: string; label: string; sort: { id: string; desc: boolean } | null };

export type DataTableProps<T> = {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  /** Nombre de lo que se lista, para el contador: «3 de 10 pacientes». */
  noun: { one: string; other: string };
  /** Título del panel; el contador pasa a la descripción. Sin título, el contador es el título. */
  title?: ReactNode;
  /** Descripción del panel cuando hay título (se muestra junto al contador). */
  description?: ReactNode;
  /** Botones extra junto al orden móvil en la cabecera del panel. */
  panelAction?: ReactNode;
  caption: string;
  search?: {
    placeholder?: string;
    ariaLabel?: string;
    /** Texto de la fila en el que buscar (sin tildes, palabra a palabra). */
    text?: (row: T) => string;
    /** Búsqueda propia. */
    match?: (row: T, term: string) => boolean;
    autoFocus?: boolean;
  };
  /** Contenido cuando no hay ninguna fila. */
  empty: ReactNode;
  /** Texto cuando los filtros no dejan ninguna fila. */
  emptyFiltered?: (term: string, hasColumnFilters: boolean) => ReactNode;
  /**
   * Filas por página. `"auto"` (por defecto): en escritorio, las que quepan en el alto disponible (la
   * tabla ocupa el resto de la página, ver `fillChain`); en móvil, 25. Un número fija el máximo.
   */
  pageSize?: number | "auto";
  /** Prefijo de las claves de URL, para tener varias tablas en una página. */
  urlPrefix?: string;
  /** Refleja búsqueda, filtros, orden y página en la URL (por defecto sí). */
  syncUrl?: boolean;
  /** Pulsar la fila (fuera de enlaces y botones) navega aquí; Cmd/Ctrl abre otra pestaña. */
  rowHref?: (row: T) => string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  /** Acciones de la fila en un menú «…». */
  rowActions?: (row: T) => DataTableAction[];
  /** Nombre de la fila para el botón de acciones («Acciones de Ana García»). */
  rowLabel?: (row: T) => string;
  /** Opciones de orden en móvil, donde no hay cabeceras. Por defecto, una por columna ordenable. */
  mobileSorts?: MobileSort[];
};

/** Celda vacía («—»). En la vista de tarjetas la fila de esa columna se oculta. */
export function EmptyCell() {
  return (
    <span data-empty className="text-muted-foreground">
      —
    </span>
  );
}

// ---------------------------------------------------------------------------
// Utilidades internas
// ---------------------------------------------------------------------------

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

const ACTIONS_ID = "_acciones";
const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

const filterKey = <T,>(c: DataTableColumn<T>) => c.filter?.key ?? c.id;
const canSort = <T,>(c: DataTableColumn<T>) => Boolean(c.sortValue || c.sortFn);

export function specsOf<T>(columns: DataTableColumn<T>[]): FilterSpec[] {
  return columns.flatMap((c) =>
    c.filter ? [{ key: filterKey(c), kind: c.filter.kind, options: c.filter.kind === "select" ? c.filter.options.map((o) => o.value) : undefined }] : [],
  );
}

/** Valor que recibe el filtro de una columna: texto, o `{ from, to }` para rangos. */
type ColumnFilterValue = string | { from: string; to: string };

function toColumnFilters<T>(values: FilterValues, columns: DataTableColumn<T>[]): ColumnFiltersState {
  return columns.flatMap((c): { id: string; value: ColumnFilterValue }[] => {
    if (!c.filter) return [];
    const key = filterKey(c);
    if (c.filter.kind === "dateRange") {
      const from = values[`${key}_desde`] ?? "";
      const to = values[`${key}_hasta`] ?? "";
      return from || to ? [{ id: c.id, value: { from, to } }] : [];
    }
    const v = values[key] ?? "";
    return v.trim() ? [{ id: c.id, value: v }] : [];
  });
}

function fromColumnFilters<T>(state: ColumnFiltersState, columns: DataTableColumn<T>[], specs: FilterSpec[]): FilterValues {
  const out = emptyFilters(specs);
  for (const { id, value } of state) {
    const c = columns.find((col) => col.id === id);
    if (!c?.filter) continue;
    const key = filterKey(c);
    if (typeof value === "object" && value) {
      const r = value as { from: string; to: string };
      out[`${key}_desde`] = r.from;
      out[`${key}_hasta`] = r.to;
    } else out[key] = String(value ?? "");
  }
  return out;
}

/** ¿Pasa la fila el filtro de la columna? */
export function matchesColumnFilter<T>(filter: DataTableFilter<T>, row: T, value: ColumnFilterValue, fallbackText?: string): boolean {
  switch (filter.kind) {
    case "text": {
      const v = String(value);
      if (!v.trim()) return true;
      if (filter.match) return filter.match(row, v);
      return matchesWords(filter.value ? filter.value(row) : fallbackText, v);
    }
    case "select": {
      const v = String(value);
      if (!v) return true;
      if (filter.match) return filter.match(row, v);
      return (filter.value ? filter.value(row) : fallbackText) === v;
    }
    case "boolean":
      return matchesBoolean(filter.value(row), String(value));
    case "dateRange": {
      const r = typeof value === "object" ? value : { from: "", to: "" };
      return inDateRange(filter.value(row), r.from, r.to);
    }
  }
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return collator.compare(String(a ?? ""), String(b ?? ""));
}

function buildColumns<T extends RowData>(columns: DataTableColumn<T>[], hasActions: boolean) {
  const helper = createColumnHelper<typeof features, T>();
  const defs = columns.map((c) =>
    helper.accessor((r: T) => {
      const v = c.sortValue?.(r);
      return v === null ? undefined : v;
    }, {
      id: c.id,
      header: c.header,
      enableSorting: canSort(c),
      enableColumnFilter: Boolean(c.filter),
      sortDescFirst: c.sortDescFirst,
      sortUndefined: "last",
      sortFn: c.sortFn
        ? (a, b) => c.sortFn!(a.original, b.original)
        : (a, b) => compareValues(c.sortValue?.(a.original), c.sortValue?.(b.original)),
      filterFn: (row, _id, value: ColumnFilterValue) =>
        c.filter ? matchesColumnFilter(c.filter, row.original, value, String(c.sortValue?.(row.original) ?? "")) : true,
      cell: ({ row }) => c.cell(row.original),
    }),
  );
  const actions = hasActions ? [helper.display({ id: ACTIONS_ID, header: "Acciones", enableSorting: false, cell: () => null })] : [];
  return helper.columns([...defs, ...actions] as never);
}

// ---------------------------------------------------------------------------
// Componente
// ---------------------------------------------------------------------------

export function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  noun,
  title,
  description,
  panelAction,
  caption,
  search,
  empty,
  emptyFiltered,
  pageSize = "auto",
  urlPrefix = "",
  syncUrl = true,
  rowHref,
  onRowClick,
  rowClassName,
  rowActions,
  rowLabel,
  mobileSorts,
}: DataTableProps<T>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const specs = useMemo(() => specsOf(columns), [columns]);
  const sortableIds = useMemo(() => columns.filter(canSort).map((c) => c.id), [columns]);
  const hasActions = Boolean(rowActions);
  const tableColumns = useMemo(() => buildColumns(columns, hasActions), [columns, hasActions]);

  const [initial] = useState(() => parseTableQuery(syncUrl ? new URLSearchParams(searchParams.toString()) : new URLSearchParams(), specs, sortableIds, urlPrefix));
  const [q, setQ] = useState(initial.q);
  const [filters, setFilters] = useState<FilterValues>(initial.filters);
  const [sorting, setSorting] = useState<SortingState>(initial.sort ? [initial.sort] : []);
  const maxPageSize = pageSize === "auto" ? undefined : pageSize;
  const fallbackPageSize = maxPageSize ?? DEFAULT_PAGE_SIZE;
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: initial.page, pageSize: fallbackPageSize });
  const rowsRef = useAutoPageSize(setPagination, { fallback: fallbackPageSize, max: maxPageSize });
  const [showFilters, setShowFilters] = useState(() => activeFilterCount(initial.filters, specs) > 0);
  const [openDialog, setOpenDialog] = useState<{ rowId: string; index: number } | null>(null);

  // Escribir no espera al filtrado: la tabla usa versiones diferidas de la búsqueda y los filtros.
  const deferredQ = useDeferredValue(q);
  const deferredFilters = useDeferredValue(filters);
  const columnFilters = useMemo(() => toColumnFilters(deferredFilters, columns), [deferredFilters, columns]);

  const searchText = search?.text;
  const searchMatch = search?.match;

  const resetPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));
  const updateFilters = (patch: FilterValues) => {
    setFilters((f) => ({ ...f, ...patch }));
    resetPage();
  };

  const firstId = columns[0]?.id;
  const table = useTable({
    features,
    columns: tableColumns,
    data,
    getRowId: (r: T) => getRowId(r),
    state: { columnFilters, globalFilter: deferredQ, sorting, pagination },
    onColumnFiltersChange: (u: Updater<ColumnFiltersState>) =>
      setFilters((f) => fromColumnFilters(functionalUpdate(u, toColumnFilters(f, columns)), columns, specs)),
    onGlobalFilterChange: (u: Updater<string>) => setQ((prev) => String(functionalUpdate(u, prev) ?? "")),
    onSortingChange: (u: Updater<SortingState>) => {
      setSorting(u);
      resetPage();
    },
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    globalFilterFn: (row, _id, value: string) => {
      if (!value.trim()) return true;
      if (searchMatch) return searchMatch(row.original, value);
      const text = searchText ? normalizeText(searchText(row.original)) : "";
      return normalizeText(value)
        .split(/\s+/)
        .filter(Boolean)
        .every((w) => text.includes(w));
    },
    // La búsqueda global se evalúa una vez por fila.
    getColumnCanGlobalFilter: (column) => column.id === firstId,
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();
  const pageRows = table.getRowModel().rows;

  // Una página fuera de rango (p. ej. una URL antigua) cae en la última disponible.
  if (pageCount > 0 && pagination.pageIndex >= pageCount) setPagination((p) => ({ ...p, pageIndex: pageCount - 1 }));

  // La URL refleja búsqueda, filtros, orden y página (solo las claves de esta tabla).
  useEffect(() => {
    if (!syncUrl) return;
    const sort = sorting[0] ? { id: sorting[0].id, desc: sorting[0].desc } : null;
    const qs = serializeTableQuery({ q, filters, sort, page: pagination.pageIndex }, specs, urlPrefix);
    const current = window.location.search.replace(/^\?/, "");
    const next = mergeQueryString(current, ownedKeys(specs, urlPrefix), qs);
    if (current !== next) {
      window.history.replaceState(window.history.state, "", next ? `${window.location.pathname}?${next}` : window.location.pathname);
    }
  }, [syncUrl, q, filters, sorting, pagination.pageIndex, specs, urlPrefix]);

  const activeCount = activeFilterCount(filters, specs);
  const hasAnyFilter = activeCount > 0 || q.trim() !== "";
  const clearFilters = () => {
    setFilters(emptyFilters(specs));
    setQ("");
    resetPage();
  };

  const clickable = Boolean(rowHref || onRowClick);
  const openRow = (e: MouseEvent, row: T) => {
    if ((e.target as HTMLElement).closest("a, button, input, [role=menuitem]")) return;
    if (onRowClick) return onRowClick(row);
    if (!rowHref) return;
    const href = rowHref(row);
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
    else router.push(href);
  };

  const filtersId = useId();
  const sorts = useMemo<MobileSort[]>(
    () =>
      mobileSorts ?? [
        { value: "", label: "Orden inicial", sort: null },
        ...columns.filter(canSort).map((c) => ({ value: `${c.sortDescFirst ? "-" : ""}${c.id}`, label: c.header, sort: { id: c.id, desc: Boolean(c.sortDescFirst) } })),
      ],
    [mobileSorts, columns],
  );
  const mobileSort = sorting[0] ? `${sorting[0].desc ? "-" : ""}${sorting[0].id}` : (sorts.find((s) => !s.sort)?.value ?? "");
  const MOBILE_DEFAULT = "__default";
  const toRadix = (v: string) => v || MOBILE_DEFAULT;

  const filterColumns = columns.filter((c) => c.filter);
  const titleId = columns.find((c) => c.card === "title")?.id ?? firstId;
  const dialogRow = openDialog ? data.find((r) => getRowId(r) === openDialog.rowId) : undefined;
  const dialogAction = dialogRow && rowActions ? rowActions(dialogRow)[openDialog!.index] : undefined;

  const counter = (
    <span className="tabular-nums" aria-live="polite">
      <TextMorph>
        {hasAnyFilter ? `${filteredCount} de ${data.length} ${noun.other}` : `${data.length} ${data.length === 1 ? noun.one : noun.other}`}
      </TextMorph>
    </span>
  );

  if (!data.length) {
    return title ? (
      <Panel title={title} description={description} action={panelAction}>
        <EmptyState>{empty}</EmptyState>
      </Panel>
    ) : (
      <EmptyState>{empty}</EmptyState>
    );
  }

  const sortSelect = sorts.length > 1 && (
    <div className="md:hidden">
      <Select
        value={sorts.some((s) => s.value === mobileSort) ? toRadix(mobileSort) : undefined}
        onValueChange={(v) => {
          const picked = sorts.find((s) => toRadix(s.value) === v);
          setSorting(picked?.sort ? [picked.sort] : []);
          resetPage();
        }}
      >
        <SelectTrigger size="sm" aria-label="Ordenar por">
          <SelectValue placeholder="Ordenar" />
        </SelectTrigger>
        <SelectContent align="end" position="popper">
          {sorts.map((s) => (
            <SelectItem key={s.value} value={toRadix(s.value)}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Panel
      title={title ?? counter}
      description={title ? (description ? <>{description} · {counter}</> : counter) : undefined}
      action={(sortSelect || panelAction) && <>{panelAction}{sortSelect}</>}
      bodyClassName="grid gap-3 px-3 pb-2 lg:flex lg:flex-col"
      fill
    >
      {(search || filterColumns.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 px-2" role="search">
          {search && (
            <div className="relative min-w-0 flex-1 basis-60">
              <Icon as={SearchIcon} size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                name={`${urlPrefix}q`}
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  resetPage();
                }}
                placeholder={search.placeholder ?? "Buscar…"}
                aria-label={search.ariaLabel ?? "Buscar"}
                className="h-9 pl-8"
                autoFocus={search.autoFocus && !q}
                enterKeyHint="search"
              />
            </div>
          )}
          {filterColumns.length > 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-9"
              aria-expanded={showFilters}
              aria-controls={filtersId}
              onClick={() => setShowFilters((s) => !s)}
            >
              <Icon as={FilterIcon} size={16} /> Filtros
              {activeCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground tabular-nums">{activeCount}</span>}
            </Button>
          )}
          {hasAnyFilter && (
            <Button type="button" variant="ghost" className="h-9" onClick={clearFilters}>
              <Icon as={CloseIcon} size={16} /> Limpiar filtros
            </Button>
          )}
        </div>
      )}

      {showFilters && filterColumns.length > 0 && (
        <div id={filtersId} className="mx-2 grid grid-cols-1 gap-3 rounded-xl border bg-background/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {filterColumns.map((c) => (
            <FilterControl key={c.id} column={c} values={filters} onChange={updateFilters} />
          ))}
        </div>
      )}

      {!filteredCount ? (
        <div className="px-2 pb-2">
          <EmptyState action={<Button variant="ghost" size="sm" onClick={clearFilters}>Limpiar filtros</Button>}>
            {emptyFiltered?.(q.trim(), activeCount > 0) ??
              (q.trim() && activeCount === 0 ? `No hay ${noun.other} que coincidan con «${q.trim()}».` : `Ningún resultado cumple estos filtros.`)}
          </EmptyState>
        </div>
      ) : (
        <>
          {/* Una sola tabla: en escritorio con cabeceras ordenables; por debajo de md cada fila es una tarjeta. */}
          {/* En escritorio el área de filas toma el alto restante; la cabecera queda fija si desplaza. */}
          <div ref={rowsRef} className="@container min-w-0 lg:min-h-0 lg:flex-1">
            <Table className="max-md:block" containerClassName="lg:h-full lg:overflow-auto">
              <caption className="sr-only">{caption}</caption>
              <TableHeader className="max-md:hidden lg:sticky lg:top-0 lg:z-10 lg:bg-card">
                {table.getHeaderGroups().map((group) => (
                  <TableRow key={group.id} className="hover:bg-transparent">
                    {group.headers.map((header) => {
                      const col = columns.find((c) => c.id === header.column.id);
                      if (header.column.id === ACTIONS_ID) {
                        return (
                          <TableHead key={header.id} className="w-10 px-3 last:pr-5">
                            <span className="sr-only">Acciones</span>
                          </TableHead>
                        );
                      }
                      const sorted = header.column.getIsSorted();
                      return (
                        <TableHead
                          key={header.id}
                          className={cn("px-3 text-xs text-muted-foreground first:pl-5 last:pr-5", col?.align === "right" && "text-right", col?.className)}
                          aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                        >
                          {header.column.getCanSort() ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={cn(
                                "-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 font-medium transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                                col?.align === "right" && "-mr-1 ml-0 flex-row-reverse",
                              )}
                            >
                              {col?.header}
                              <Icon
                                as={sorted === "asc" ? ChevronUpIcon : sorted === "desc" ? ChevronDownIcon : ChevronsUpDownIcon}
                                size={14}
                                className={cn(!sorted && "opacity-40")}
                              />
                            </button>
                          ) : (
                            <span className="font-medium">{col?.header}</span>
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className="max-md:grid max-md:gap-2 max-md:[&_tr:last-child]:border">
                {pageRows.map((row) => (
                  <TableRow
                    key={row.id}
                    className={cn(
                      "max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:rounded-xl max-md:border max-md:px-3 max-md:py-2.5",
                      clickable && "cursor-pointer hover:bg-accent/50",
                      rowClassName?.(row.original),
                    )}
                    onClick={clickable ? (e) => openRow(e, row.original) : undefined}
                  >
                    {row.getAllCells().map((cell) => {
                      const id = cell.column.id;
                      if (id === ACTIONS_ID) {
                        const actions = rowActions?.(row.original) ?? [];
                        return (
                          <TableCell key={cell.id} className="w-10 text-right max-md:col-start-2 max-md:row-start-1 max-md:-my-1 max-md:p-0 md:px-3 md:py-1.5 md:last:pr-5">
                            {actions.length > 0 && (
                              <RowActionsMenu
                                actions={actions}
                                label={rowLabel?.(row.original)}
                                onDialog={(index) => setOpenDialog({ rowId: row.id, index })}
                              />
                            )}
                          </TableCell>
                        );
                      }
                      const col = columns.find((c) => c.id === id);
                      const role = id === titleId ? "title" : col?.card;
                      return (
                        <TableCell
                          key={cell.id}
                          data-label={col?.header}
                          className={cn(
                            "max-md:block max-md:min-w-0 max-md:p-0 max-md:text-left max-md:break-words max-md:whitespace-normal max-md:has-[[data-empty]]:hidden md:px-3 md:py-2.5 md:first:pl-5 md:last:pr-5",
                            col?.align === "right" && "text-right",
                            role === "title"
                              ? "max-md:col-start-1 max-md:row-start-1 max-md:font-medium"
                              : "max-md:col-span-2 max-md:text-[0.8rem]",
                            !role && "max-md:before:mr-1.5 max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]",
                            role === "hidden" && "max-md:hidden",
                            col?.className,
                          )}
                        >
                          {col?.cell(row.original)}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {pageCount > 1 && (
            <PaginationBar pageIndex={pagination.pageIndex} pageCount={pageCount} onPrevious={() => table.previousPage()} onNext={() => table.nextPage()} />
          )}
        </>
      )}

      {dialogAction?.dialog?.({ open: true, onOpenChange: (o) => !o && setOpenDialog(null) })}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Menú de acciones de fila
// ---------------------------------------------------------------------------

function RowActionsMenu({ actions, label, onDialog }: { actions: DataTableAction[]; label?: string; onDialog: (index: number) => void }) {
  const normal = actions.map((a, i) => [a, i] as const).filter(([a]) => !a.destructive);
  const destructive = actions.map((a, i) => [a, i] as const).filter(([a]) => a.destructive);
  const item = ([a, i]: readonly [DataTableAction, number]) => {
    const content = (
      <>
        {a.icon && <Icon as={a.icon} size={15} />}
        {a.label}
      </>
    );
    if (a.href) {
      return (
        <DropdownMenuItem key={i} asChild disabled={a.disabled} variant={a.destructive ? "destructive" : "default"}>
          <Link href={a.href}>{content}</Link>
        </DropdownMenuItem>
      );
    }
    return (
      <DropdownMenuItem
        key={i}
        disabled={a.disabled}
        variant={a.destructive ? "destructive" : "default"}
        onSelect={() => {
          if (a.dialog) onDialog(i);
          else a.onSelect?.();
        }}
      >
        {content}
      </DropdownMenuItem>
    );
  };
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label ? `Acciones de ${label}` : "Acciones"}>
          <Ellipsis size={16} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-40" onCloseAutoFocus={(e) => e.preventDefault()}>
        {normal.map(item)}
        {normal.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
        {destructive.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------------------------------------------------------------------
// Controles de filtro
// ---------------------------------------------------------------------------

const ALL = "__all";

function FilterControl<T>({ column, values, onChange }: { column: DataTableColumn<T>; values: FilterValues; onChange: (patch: FilterValues) => void }) {
  const id = useId();
  const f = column.filter!;
  const key = filterKey(column);
  const label = f.label ?? column.header;

  if (f.kind === "dateRange") {
    const [from, to] = filterKeys({ key, kind: "dateRange" }) as [string, string];
    return (
      <fieldset className="grid gap-1.5 sm:col-span-2">
        <legend className="mb-1.5 text-sm leading-none font-medium">{label}</legend>
        <div className="grid grid-cols-2 gap-2">
          <FormDatePicker
            label={`${label}: desde`}
            placeholder="Desde"
            value={values[from] ?? ""}
            max={values[to] || undefined}
            onChange={(v) => onChange({ [from]: v })}
          />
          <FormDatePicker
            label={`${label}: hasta`}
            placeholder="Hasta"
            value={values[to] ?? ""}
            min={values[from] || undefined}
            onChange={(v) => onChange({ [to]: v })}
          />
        </div>
      </fieldset>
    );
  }

  if (f.kind === "text") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="search"
          value={values[key] ?? ""}
          onChange={(e) => onChange({ [key]: e.target.value })}
          placeholder={f.placeholder ?? "Contiene…"}
          inputMode={f.inputMode}
          className="h-8"
        />
      </div>
    );
  }

  const options = f.kind === "boolean" ? [{ value: "si", label: f.trueLabel ?? "Sí" }, { value: "no", label: f.falseLabel ?? "No" }] : f.options;
  const allLabel = f.kind === "select" ? (f.allLabel ?? "Todos") : "Todos";
  const value = values[key] ?? "";
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || ALL} onValueChange={(v) => onChange({ [key]: v === ALL ? "" : v })}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
