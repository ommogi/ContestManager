"use client";

import { useActionState, useId, useState, type ElementType, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage, type ActionState } from "@/components/form-message";
import { KeepForm } from "@/components/keep-form";
import { toastResult } from "@/lib/action-toast";

type ConfirmCommon = {
  confirmLabel?: string;
  pendingLabel?: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  fields?: Record<string, string>;
  /** Si se indica, muestra un campo de motivo. `required` lo hace obligatorio. */
  reason?: { label: string; required?: boolean };
  destructive?: boolean;
  /** Campos extra dentro del formulario. */
  children?: ReactNode;
};

/**
 * Formulario de confirmación sin contenedor: campos ocultos, campos extra, motivo opcional y los botones
 * «Volver» / confirmar. Lo usa `ConfirmAction` dentro de un diálogo y la ficha de la cita dentro de su popover.
 */
export function ConfirmForm({
  title,
  titleAs: Title = "h3",
  descriptionAs: Description = "p",
  description,
  confirmLabel = "Confirmar",
  pendingLabel = "Procesando…",
  action,
  fields = {},
  reason,
  destructive = true,
  children,
  onDone,
  onCancel,
}: ConfirmCommon & {
  title: string;
  description?: ReactNode;
  /** Dentro de un diálogo, su `DialogTitle` / `DialogDescription`: así el diálogo tiene nombre. */
  titleAs?: ElementType;
  descriptionAs?: ElementType;
  /** Tras terminar bien (ya se ha mostrado el aviso). */
  onDone?: () => void;
  /** Al pulsar «Volver». */
  onCancel: () => void;
}) {
  const reasonId = useId();
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await action(prev, fd);
    if (res?.ok) {
      toastResult(res);
      onDone?.();
    }
    return res;
  }, null);

  return (
    <KeepForm action={formAction} state={state} className="grid gap-4">
      <div className="grid gap-1">
        <Title className="text-base font-semibold">{title}</Title>
        {description && <Description className="text-sm text-muted-foreground">{description}</Description>}
      </div>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {reason && (
        <div className="grid gap-1.5">
          <Label htmlFor={reasonId}>{reason.label}</Label>
          <Textarea id={reasonId} name="reason" required={reason.required} rows={2} autoFocus />
        </div>
      )}
      <FormMessage state={state?.error ? state : null} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Volver
        </Button>
        <SubmitButton variant={destructive ? "destructive" : "default"} pendingText={pendingLabel}>
          {confirmLabel}
        </SubmitButton>
      </div>
    </KeepForm>
  );
}

/**
 * Pide confirmación antes de una acción delicada (cancelar cita, anular cobro, ajustar bono...).
 * Envía un formulario a la server action con los campos ocultos indicados y, opcionalmente, un motivo.
 * Sin `trigger` y con `open`/`onOpenChange` funciona controlado (p. ej. desde el menú de acciones de una tabla).
 */
export function ConfirmAction({
  trigger,
  title,
  description,
  open: openProp,
  onOpenChange,
  ...common
}: ConfirmCommon & {
  trigger?: ReactNode;
  title: string;
  description?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internal, setInternal] = useState(false);
  const open = openProp ?? internal;
  const setOpen = (o: boolean) => {
    if (openProp === undefined) setInternal(o);
    onOpenChange?.(o);
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent {...(description ? {} : { "aria-describedby": undefined })}>
        <ConfirmContent title={title} description={description} onDone={() => setOpen(false)} {...common} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Contenido del diálogo. Se monta al abrirlo, así que el error de un intento anterior no reaparece. */
function ConfirmContent({
  title,
  description,
  confirmLabel = "Confirmar",
  pendingLabel = "Procesando…",
  action,
  fields = {},
  reason,
  destructive = true,
  children,
  onDone,
}: ConfirmCommon & { title: string; description?: ReactNode; onDone: () => void }) {
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await action(prev, fd);
    if (res?.ok) {
      toastResult(res);
      onDone();
    }
    return res;
  }, null);

  return (
    <KeepForm action={formAction} state={state} className="grid gap-4">
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
      </AlertDialogHeader>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {reason && (
        <div className="grid gap-1.5">
          <Label htmlFor="confirm-reason">{reason.label}</Label>
          <Textarea id="confirm-reason" name="reason" required={reason.required} rows={2} />
        </div>
      )}
      <FormMessage state={state?.error ? state : null} />
      <AlertDialogFooter>
        <AlertDialogCancel type="button">Volver</AlertDialogCancel>
        <SubmitButton variant={destructive ? "destructive" : "default"} pendingText={pendingLabel}>
          {confirmLabel}
        </SubmitButton>
      </AlertDialogFooter>
    </KeepForm>
  );
}
