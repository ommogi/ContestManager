/**
 * Conversión entre los valores de formulario de los selectores de fecha/hora y `Date`.
 * Las fechas son de calendario (sin zona): se leen y escriben con los componentes LOCALES del Date
 * (getFullYear/getMonth/getDate), nunca con toISOString, que pasaría por UTC y podría mover el día.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** `Date` → "YYYY-MM-DD" con el día local que ve el usuario. */
export function toDateValue(date: Date | undefined | null): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "YYYY-MM-DD" → `Date` a medianoche local, o `undefined` si no es una fecha real (p. ej. 2026-02-30). */
export function parseDateValue(value: string | undefined | null): Date | undefined {
  const m = value ? DATE_RE.exec(value.trim()) : null;
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return undefined;
  return date;
}

/** Normaliza una hora a "HH:mm" ("9:05" → "09:05", "09:00:00" → "09:00"); "" si no es válida. */
export function normalizeTimeValue(value: string | undefined | null): string {
  const m = value ? TIME_RE.exec(value.trim()) : null;
  if (!m) return "";
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return "";
  return `${pad(h)}:${pad(min)}`;
}
