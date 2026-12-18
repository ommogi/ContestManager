/**
 * Lógica pura de las tablas de datos: normalización de texto, coincidencias de filtros y
 * reflejo del estado (búsqueda, filtros, orden y página) en la URL. Sin React para poder probarla.
 */

export type FilterKind = "text" | "select" | "boolean" | "dateRange";

/** Lo mínimo de un filtro para leerlo y escribirlo en la URL. */
export type FilterSpec = {
  /** Clave en la URL (sin prefijo). Un rango de fechas usa `<key>_desde` y `<key>_hasta`. */
  key: string;
  kind: FilterKind;
  /** Valores admitidos de un `select` (los demás se ignoran al leer la URL). */
  options?: readonly string[];
};

/** Valores de los filtros por clave de URL (sin prefijo). Vacío = sin filtro. */
export type FilterValues = Record<string, string>;

export type SortState = { id: string; desc: boolean } | null;

export type TableQuery = { q: string; filters: FilterValues; sort: SortState; page: number };

export const BOOLEAN_OPTIONS = ["si", "no"] as const;

/** Minúsculas y sin tildes ni diéresis: «Begoña Núñez» → «begona nunez». */
export function normalizeText(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/** ¿Contiene el texto todas las palabras buscadas (en cualquier orden, sin tildes ni mayúsculas)? */
export function matchesWords(haystack: string | null | undefined, needle: string): boolean {
  const words = normalizeText(needle).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = normalizeText(haystack);
  return words.every((w) => h.includes(w));
}

/** ¿Está el día (YYYY-MM-DD, o un ISO cuyo día local ya se ha calculado) dentro del rango inclusivo? */
export function inDateRange(day: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!day) return false;
  const d = day.slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
}

/** Filtro sí/no: «si» exige verdadero, «no» falso, vacío no filtra. */
export function matchesBoolean(value: boolean, filter: string): boolean {
  if (filter === "si") return value;
  if (filter === "no") return !value;
  return true;
}

/** Claves de URL de un filtro. */
export function filterKeys(spec: FilterSpec): string[] {
  return spec.kind === "dateRange" ? [`${spec.key}_desde`, `${spec.key}_hasta`] : [spec.key];
}

/** Todas las claves de URL que gestiona una tabla (con prefijo). */
export function ownedKeys(specs: FilterSpec[], prefix = ""): string[] {
  return ["q", ...specs.flatMap(filterKeys), "orden", "pagina"].map((k) => prefix + k);
}

/** Filtros activos (un rango de fechas cuenta como uno), sin contar la búsqueda global. */
export function activeFilterCount(values: FilterValues, specs: FilterSpec[]): number {
  return specs.filter((s) => filterKeys(s).some((k) => (values[k] ?? "").trim())).length;
}

export function emptyFilters(specs: FilterSpec[]): FilterValues {
  return Object.fromEntries(specs.flatMap(filterKeys).map((k) => [k, ""]));
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: Params, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.slice(0, 200) : "";
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Lee búsqueda, filtros, orden y página de la URL. Ignora valores no válidos y columnas no ordenables. */
export function parseTableQuery(params: Params, specs: FilterSpec[], sortableIds: readonly string[], prefix = ""): TableQuery {
  const filters = emptyFilters(specs);
  for (const spec of specs) {
    for (const key of filterKeys(spec)) {
      const raw = read(params, prefix + key);
      if (spec.kind === "dateRange") filters[key] = isDay(raw) ? raw : "";
      else if (spec.kind === "boolean") filters[key] = (BOOLEAN_OPTIONS as readonly string[]).includes(raw) ? raw : "";
      else if (spec.kind === "select") filters[key] = !spec.options || spec.options.includes(raw) ? raw : "";
      else filters[key] = raw;
    }
  }
  const orden = read(params, prefix + "orden");
  const desc = orden.startsWith("-");
  const id = desc ? orden.slice(1) : orden;
  const page = Number.parseInt(read(params, prefix + "pagina"), 10);
  return {
    q: read(params, prefix + "q"),
    filters,
    sort: id && sortableIds.includes(id) ? { id, desc } : null,
    page: Number.isFinite(page) && page > 1 ? page - 1 : 0,
  };
}

/** Serializa el estado de una tabla (solo sus claves, omitiendo lo que está por defecto). */
export function serializeTableQuery({ q, filters, sort, page }: TableQuery, specs: FilterSpec[], prefix = ""): string {
  const p = new URLSearchParams();
  const set = (k: string, v: string | undefined) => {
    if (v?.trim()) p.set(prefix + k, v);
  };
  set("q", q);
  for (const spec of specs) for (const key of filterKeys(spec)) set(key, filters[key]);
  if (sort) p.set(prefix + "orden", `${sort.desc ? "-" : ""}${sort.id}`);
  if (page > 0) p.set(prefix + "pagina", String(page + 1));
  return p.toString();
}

/**
 * Sustituye en una query string existente las claves de una tabla por su nuevo estado y conserva las
 * demás (otros parámetros de la página u otra tabla con otro prefijo).
 */
export function mergeQueryString(current: string, owned: string[], next: string): string {
  const out = new URLSearchParams(current.replace(/^\?/, ""));
  for (const k of owned) out.delete(k);
  new URLSearchParams(next).forEach((v, k) => out.append(k, v));
  return out.toString();
}
