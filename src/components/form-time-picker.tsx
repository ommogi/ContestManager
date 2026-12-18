"use client";

import { useState } from "react";
import { TimePicker } from "@/components/arc/time-picker/time-picker";
import { normalizeTimeValue } from "@/lib/date-input";
import { cn } from "@/lib/utils";
import { HiddenFormValue } from "@/components/form-hidden-value";

export type FormTimePickerProps = {
  /** Id del botón del selector, para `<Label htmlFor>` / `<Field htmlFor>`. */
  id?: string;
  /** Nombre del campo: el formulario envía "HH:mm" (hora local de la clínica) o "". */
  name?: string;
  /** Etiqueta accesible. Oculta por defecto porque el `Field` de fuera ya la muestra; `showLabel` la pinta. */
  label: string;
  showLabel?: boolean;
  /** Controlado: "HH:mm" o "". */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Paso de la lista, en minutos. */
  minuteStep?: 1 | 5 | 10 | 15 | 30;
  /** Límites "HH:mm", inclusivos. */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

/** Selector de hora (Arc) para formularios: formato 24 h y valor "HH:mm" en un input con `name`. */
export function FormTimePicker({
  id,
  name,
  label,
  showLabel = false,
  value,
  defaultValue = "",
  onChange,
  minuteStep = 15,
  min,
  max,
  required,
  disabled,
  placeholder = "Hora",
  className,
}: FormTimePickerProps) {
  const [internal, setInternal] = useState(() => normalizeTimeValue(defaultValue));
  const current = value !== undefined ? normalizeTimeValue(value) : internal;
  const set = (next: string) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };

  return (
    <div className={cn("relative min-w-0 [--border:var(--input)] [--control-height-md:2rem]", className)}>
      <TimePicker
        id={id}
        label={label}
        hideLabel={!showLabel}
        value={current}
        onChange={(next) => set(normalizeTimeValue(next))}
        minuteStep={minuteStep}
        min={min ? normalizeTimeValue(min) : undefined}
        max={max ? normalizeTimeValue(max) : undefined}
        format="24h"
        placeholder={placeholder}
        disabled={disabled}
        labels={{ options: "horas", empty: "sin elegir" }}
      />
      <HiddenFormValue
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        focusId={id}
        onReset={() => {
          if (value === undefined) setInternal(normalizeTimeValue(defaultValue));
        }}
        onFill={(raw) => set(normalizeTimeValue(raw))}
      />
    </div>
  );
}
