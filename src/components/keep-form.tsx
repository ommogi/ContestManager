"use client";

import { useEffect, useRef, type ComponentProps, type RefObject } from "react";
import type { ActionState } from "@/components/form-message";

/**
 * `<form action>` que conserva lo escrito. React 19 vacía el formulario tras cada envío, también si la
 * acción devuelve un error, y los Select, Checkbox y Switch de Radix escuchan ese «reset» para volver a su valor
 * inicial: quien reintentaba enviaba otros datos sin darse cuenta. Lo cortamos en captura, antes de
 * que llegue al formulario. `allowReset` deja pasar los que pedimos nosotros (`resetOnSuccess`).
 *
 * Con `state`, si el error dice a qué campo corresponde (`field`), lo marca para lectores de pantalla.
 */
export function KeepForm({
  state,
  allowReset,
  formRef,
  ...props
}: Omit<ComponentProps<"form">, "ref"> & {
  state?: ActionState;
  allowReset?: RefObject<boolean>;
  formRef?: RefObject<HTMLFormElement | null>;
}) {
  const own = useRef<HTMLFormElement>(null);
  const ref = formRef ?? own;

  useEffect(() => {
    const keep = (e: Event) => {
      if (e.target !== ref.current || allowReset?.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    document.addEventListener("reset", keep, true);
    return () => document.removeEventListener("reset", keep, true);
  }, [ref, allowReset]);

  useEffect(() => {
    const form = ref.current;
    if (!form || !state?.error || !state.field) return;
    const control = visibleControl(form, state.field);
    const message = form.querySelector("[data-form-message]");
    if (!control || !message) return;
    const before = control.getAttribute("aria-describedby");
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-describedby", [before, message.id].filter(Boolean).join(" "));
    return () => {
      control.removeAttribute("aria-invalid");
      if (before) control.setAttribute("aria-describedby", before);
      else control.removeAttribute("aria-describedby");
    };
  }, [ref, state]);

  return <form ref={ref} {...props} />;
}

/** El control que ve el usuario: los selectores de Arc y Radix llevan su valor en un input oculto y el `id` en el botón. */
function visibleControl(form: HTMLFormElement, field: string): Element | null {
  const named = form.querySelector(`[name="${CSS.escape(field)}"]`);
  if (named && !named.matches('[type="hidden"], [aria-hidden="true"]')) return named;
  return form.querySelector(`#${CSS.escape(field)}`);
}
