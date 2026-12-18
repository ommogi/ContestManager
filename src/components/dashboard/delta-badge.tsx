import { cn } from "@/lib/utils";

/** Variación con flecha: verde si mejora, rojo si empeora (según si «subir» es bueno). */
export function DeltaBadge({ value, goodWhenUp = true, suffix = "%", className }: { value: number | null; goodWhenUp?: boolean; suffix?: string; className?: string }) {
  if (value == null || !Number.isFinite(value)) return null;
  const up = value >= 0;
  const good = up === goodWhenUp;
  const text = `${Math.abs(value).toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}${suffix === "%" ? " %" : suffix}`;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", good ? "text-positive" : "text-negative", className)}>
      <span className={cn("flex size-3.5 items-center justify-center rounded-full", good ? "bg-positive" : "bg-negative")} aria-hidden>
        <svg viewBox="0 0 10 10" className={cn("size-2.5 text-background", !up && "rotate-180")}>
          <path d="M5 2v6M2.5 4.5 5 2l2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="sr-only">{up ? "Sube" : "Baja"} </span>
      {text}
    </span>
  );
}
