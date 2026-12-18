import { toast } from "sonner";
import type { ActionState } from "@/components/form-message";

/** Avisos tras una acción: el éxito y, aparte y con más tiempo en pantalla, lo que conviene revisar. */
export function toastResult(res: ActionState) {
  if (res?.ok) toast.success(res.ok);
  if (res?.warn) toast.warning(res.warn, { duration: 8000 });
}
