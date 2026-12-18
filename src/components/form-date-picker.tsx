"use client";

import { useState } from "react";
import { DatePicker } from "@/components/arc/date-picker/date-picker";
import { parseDateValue, toDateValue } from "@/lib/date-input";
import { cn } from "@/lib/utils";
import { HiddenFormValue } from "@/components/form-hidden-value";

const ES_LABELS = {
  clear: "Borrar",
  selected: (formatted: string) => `Elegido: ${formatted}`,
  empty: "Elige un día",
  calendar: "calendario",
  today: "Hoy",
  previousMonth: "Mes anterior",
  nextMonth: "Mes siguiente",
};
const ES_FORMAT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };

export type FormDatePickerProps = {
  /** Id del botón del selector, para `<Label htmlFor>` / `<Field htmlFor>`. */
  id?: string;
  /** Nombre del campo: el formulario envía "YYYY-MM-DD" (día local, sin zona) o "" si está vacío. */
  name?: string;
  /** Etiqueta accesible. Oculta por defecto porque el `Field` de fuera ya la muestra; `showLabel` la pinta. */
  label: string;
  showLabel?: boolean;
  /** Controlado: "YYYY-MM-DD" o "". */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Límites "YYYY-MM-DD", inclusivos. */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  format?: Intl.DateTimeFormatOptions;
  className?: string;
};

/** Selector de fecha (Arc) para formularios: español, semana que empieza en lunes y valor "YYYY-MM-DD" en un input con `name`. */
export function FormDatePicker({
  id,
  name,
  label,
  showLabel = false,
  value,
  defaultValue = "",
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = "Fecha",
  format = ES_FORMAT,
  className,
}: FormDatePickerProps) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;
  const set = (next: string) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };

  return (
    <div className={cn("relative min-w-0 [--border:var(--input)] [--control-height-md:2rem]", className)}>
      <DatePicker
        id={id}
        label={label}
        hideLabel={!showLabel}
        value={parseDateValue(current)}
        onChange={(date) => set(toDateValue(date))}
        minDate={parseDateValue(min)}
        maxDate={parseDateValue(max)}
        placeholder={placeholder}
        locale="es-ES"
        format={format}
        weekStartsOn={1}
        showToday
        labels={ES_LABELS}
        disabled={disabled}
        aria-required={required || undefined}
      />
      <HiddenFormValue
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        focusId={id}
        onReset={() => {
          if (value === undefined) setInternal(defaultValue);
        }}
        onFill={(raw) => {
          const parsed = parseDateValue(raw);
          set(parsed ? toDateValue(parsed) : "");
        }}
      />
    </div>
  );
}
