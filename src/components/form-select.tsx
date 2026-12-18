"use client";

import { useState, type ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type FormSelectOption = { value: string; label: ReactNode; disabled?: boolean };

/** Radix no admite items con valor "": usamos un centinela y lo traducimos de vuelta a "". */
const EMPTY = "__empty__";
const toRadix = (v: string) => (v === "" ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? "" : v);

/**
 * Select de shadcn listo para formularios con server actions.
 * El valor viaja en un <input type="hidden" name> (con "" para las opciones de «ninguno»),
 * así que el FormData es idéntico al de un <select> nativo. El `id` va al disparador,
 * de modo que `<Field htmlFor>` lo etiqueta. Sin `placeholder`, como un <select> nativo,
 * arranca en la primera opción si `defaultValue` no coincide con ninguna.
 */
export function FormSelect({
  id,
  name,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  required,
  disabled,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: {
  id?: string;
  name?: string;
  options: FormSelectOption[];
  /** Controlado: el padre guarda el valor. */
  value?: string;
  defaultValue?: string | number | null;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  const [internal, setInternal] = useState(() => {
    const initial = defaultValue == null ? "" : String(defaultValue);
    if (placeholder || options.some((o) => o.value === initial)) return initial;
    return options[0]?.value ?? "";
  });
  const current = value ?? internal;
  // Sin opción "" el valor vacío muestra el placeholder.
  const hasEmptyOption = options.some((o) => o.value === "");
  const radixValue = current === "" && !hasEmptyOption ? "" : toRadix(current);

  return (
    <>
      <Select
        value={radixValue}
        onValueChange={(v) => {
          const next = fromRadix(v);
          setInternal(next);
          onValueChange?.(next);
        }}
        required={required}
        disabled={disabled}
      >
        <SelectTrigger id={id} aria-label={ariaLabel} aria-describedby={ariaDescribedBy} className={cn("w-full min-w-0", className)}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={toRadix(o.value)} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
    </>
  );
}
