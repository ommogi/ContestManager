import { TZDate, tz } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { es } from "date-fns/locale";

export const APP_TZ = "Europe/Madrid";

/** Fecha y hora locales de los concursos ("2026-12-14", "09:30") → instante UTC. */
export function localToUtc(date: string, time: string, timeZone = APP_TZ): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, timeZone).getTime());
}

/** Formatea un instante en la zona de los concursos, en español. */
export function fmt(date: Date | string, pattern: string, timeZone = APP_TZ): string {
  return format(new Date(date), pattern, { in: tz(timeZone), locale: es });
}

export const fmtDate = (d: Date | string) => fmt(d, "d 'de' MMMM");
export const fmtDateShort = (d: Date | string) => fmt(d, "dd/MM/yyyy");
export const fmtTime = (d: Date | string) => fmt(d, "HH:mm");
export const fmtDateTime = (d: Date | string) => fmt(d, "dd/MM/yyyy HH:mm");
export const fmtWeekdayDate = (d: Date | string) => fmt(d, "EEEE d 'de' MMMM");

/** Día local (YYYY-MM-DD) de un instante en la zona de los concursos. */
export const localDay = (d: Date | string, timeZone = APP_TZ) => fmt(d, "yyyy-MM-dd", timeZone);

/** Día ISO de la semana (1 = lunes … 7 = domingo) de una fecha local. */
export function isoWeekday(date: string, timeZone = APP_TZ): number {
  const d = localToUtc(date, "12:00", timeZone);
  return Number(format(d, "i", { in: tz(timeZone) }));
}

/** ¿Es una fecha local real con formato YYYY-MM-DD? (rechaza p. ej. "2026-02-30" o texto libre) */
export function isLocalDate(s: string, timeZone = APP_TZ): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = localToUtc(s, "12:00", timeZone);
  return !Number.isNaN(d.getTime()) && localDay(d, timeZone) === s;
}

/** ¿Es una hora HH:MM válida? (los segundos que añaden algunos navegadores se aceptan y se ignoran) */
export const isLocalTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(s);

/** Suma días a una fecha local YYYY-MM-DD. */
export function addLocalDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return format(addDays(new Date(y, m - 1, d), days), "yyyy-MM-dd");
}

/** Lunes de la semana de una fecha local. */
export function startOfLocalWeek(date: string): string {
  return addLocalDays(date, 1 - isoWeekday(date));
}

/** Rango UTC [inicio, fin) que cubre un día local completo. */
export function localDayRange(date: string, timeZone = APP_TZ): { start: Date; end: Date } {
  return { start: localToUtc(date, "00:00", timeZone), end: localToUtc(addLocalDays(date, 1), "00:00", timeZone) };
}

export const today = (timeZone = APP_TZ) => localDay(new Date(), timeZone);

/** Instante ISO a `days` días de ahora (negativo = pasado). */
export const isoDaysFromNow = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

/** Minutos que faltan hasta un instante (negativo si ya pasó). */
export const minutesUntil = (d: Date | string) => (new Date(d).getTime() - Date.now()) / 60000;
