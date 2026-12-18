"use client";

import { useState } from "react";
import { DateRangePicker, type DateRangeLabels, type DateRangePreset } from "@/components/arc/date-range-picker/date-range-picker";
import { parseDateValue, toDateValue } from "@/lib/date-input";
import { cn } from "@/lib/utils";
import { HiddenFormValue } from "@/components/form-hidden-value";

const ES_LABELS: Partial<DateRangeLabels> = {
  empty: "Sin fechas",
  presets: "Atajos",
  previousMonth: "Mes anterior",
  nextMonth: "Mes siguiente",
  pickEnd: "Elige el último día",
  cancel: "Cancelar",
  apply: "Aplicar",
  days: (n) => `${n} ${n === 1 ? "día" : "días"}`,
  choosingEnd: (start) => `Empieza el ${start}. Elige el último día.`,
};

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Lunes = 0 … domingo = 6. */
const weekday = (d: Date) => (d.getDay() + 6) % 7;

/** Atajos hacia delante: un festivo o un cierre se programa, no se mira hacia atrás. */
const FUTURE_PRESETS: DateRangePreset[] = [
  { label: "Hoy", range: (t) => ({ start: t, end: t }) },
  { label: "Mañana", range: (t) => ({ start: addDays(t, 1), end: addDays(t, 1) }) },
  { label: "Resto de la semana", range: (t) => ({ start: t, end: addDays(t, 6 - weekday(t)) }) },
  { label: "Próxima semana", range: (t) => ({ start: addDays(t, 7 - weekday(t)), end: addDays(t, 13 - weekday(t)) }) },
  { label: "Próximos 15 días", range: (t) => ({ start: t, end: addDays(t, 14) }) },
  { label: "Resto del mes", range: (t) => ({ start: t, end: new Date(t.getFullYear(), t.getMonth() + 1, 0) }) },
];

export type DateRangeValue = { from: string; to: string };

/**
 * Selector de rango de fechas (Arc) para formularios: español, semana que empieza en lunes y dos inputs con `name`
 * ("YYYY-MM-DD", día local). Un solo día elegido envía el mismo valor en los dos.
 */
export function FormDateRangePicker({
  id,
  name,
  nameTo,
  label,
  defaultValue,
  min,
  max,
  required,
  placeholder = "Elige los días",
  className,
}: {
  /** Id del botón, para `<Field htmlFor>`. */
  id?: string;
  /** Campo del primer día. */
  name: string;
  /** Campo del último día. */
  nameTo: string;
  label: string;
  defaultValue?: DateRangeValue;
  /** Límites "YYYY-MM-DD", inclusivos. */
  min?: string;
  max?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const empty = { from: "", to: "" };
  const [range, setRange] = useState<DateRangeValue>(defaultValue ?? empty);
  const start = parseDateValue(range.from);
  const end = parseDateValue(range.to) ?? start;

  return (
    <div className={cn("relative min-w-0 [--border:var(--input)] [--control-height-md:2rem]", className)}>
      <DateRangePicker
        id={id}
        label={label}
        value={start && end ? { start, end } : null}
        onChange={(r) => setRange({ from: toDateValue(r.start), to: toDateValue(r.end) })}
        minDate={parseDateValue(min)}
        maxDate={parseDateValue(max)}
        placeholder={placeholder}
        presets={FUTURE_PRESETS}
        locale="es-ES"
        weekStartsOn={1}
        labels={ES_LABELS}
      />
      <HiddenFormValue
        name={name}
        value={range.from}
        required={required}
        focusId={id}
        onReset={() => setRange(defaultValue ?? empty)}
        onFill={(raw) => {
          const d = parseDateValue(raw);
          setRange((r) => ({ from: d ? toDateValue(d) : "", to: r.to || (d ? toDateValue(d) : "") }));
        }}
      />
      <HiddenFormValue
        name={nameTo}
        value={range.to || range.from}
        onFill={(raw) => {
          const d = parseDateValue(raw);
          setRange((r) => ({ ...r, to: d ? toDateValue(d) : "" }));
        }}
      />
    </div>
  );
}
