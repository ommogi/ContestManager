"use client";

import { useEffect, useRef } from "react";

/**
 * Input invisible que lleva el valor de un selector (fecha u hora) al formulario.
 * No es `type="hidden"` para que `required` siga validando en el navegador: si falta, el navegador lo enfoca
 * y el foco pasa al botón del selector (`focusId`). Acepta que se rellene (autocompletado, tests e2e con `fill`).
 * Al resetear el formulario (form.reset(), o React tras una acción) avisa con `onReset`, como haría un input nativo.
 */
export function HiddenFormValue({
  name,
  value,
  required,
  disabled,
  focusId,
  onFill,
  onReset,
}: {
  name?: string;
  value: string;
  required?: boolean;
  disabled?: boolean;
  focusId?: string;
  onFill: (raw: string) => void;
  onReset?: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const resetRef = useRef(onReset);
  useEffect(() => {
    resetRef.current = onReset;
  });
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const handle = () => resetRef.current?.();
    form.addEventListener("reset", handle);
    return () => form.removeEventListener("reset", handle);
  }, []);
  if (!name && !required) return null;
  return (
    <input
      ref={ref}
      name={name}
      value={value}
      required={required}
      disabled={disabled}
      onChange={(e) => onFill(e.target.value)}
      onFocus={() => {
        if (focusId) document.getElementById(focusId)?.focus();
      }}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      data-picker-value=""
      className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
    />
  );
}
