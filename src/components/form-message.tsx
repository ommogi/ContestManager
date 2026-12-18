import { useId } from "react";
import { cn } from "@/lib/utils";

export type ActionState = {
  error?: string;
  ok?: string;
  /** Guardado, pero con algo que conviene saber (p. ej. la cita cae en una ausencia). Se muestra aparte del éxito. */
  warn?: string;
  /** Campo (`name`) al que se refiere el error: `KeepForm` lo enlaza con el mensaje. */
  field?: string;
} | null;

export function FormMessage({ state, className }: { state: ActionState; className?: string }) {
  const id = useId();
  if (!state?.error && !state?.ok) return null;
  return (
    <p
      id={id}
      data-form-message=""
      role={state.error ? "alert" : "status"}
      className={cn(
        "rounded-md px-3 py-2 text-sm",
        state.error
          ? "bg-destructive/10 text-destructive"
          : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
        className,
      )}
    >
      {state.error ?? state.ok}
    </p>
  );
}
