"use client";

import { useState } from "react";

type Row = { label: string; completed: number; noShow: number; cancelled: number };

const SERIES = [
  { key: "completed", label: "Completadas", color: "var(--chart-1)" },
  { key: "noShow", label: "No presentados", color: "var(--chart-2)" },
  { key: "cancelled", label: "Canceladas", color: "var(--chart-3)" },
] as const;

const DAY = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado" } as Record<string, string>;

/** Barras agrupadas por día de la semana: completadas, ausencias y cancelaciones (8 semanas). */
export function WeekdayBars({ data, height = 190 }: { data: Row[]; height?: number }) {
  const [hover, setHover] = useState<{ row: number; s: number } | null>(null);
  const max = Math.max(1, ...data.flatMap((r) => [r.completed, r.noShow, r.cancelled]));
  const bar = 12;
  const gap = 3;
  const groupW = bar * 3 + gap * 2;
  const hv = hover ? { row: data[hover.row]!, s: SERIES[hover.s]! } : null;

  return (
    <div className="grid gap-3">
      <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden /> {s.label}
          </li>
        ))}
      </ul>
      <div className="relative">
        <div className="flex items-end justify-between gap-2 border-b px-1" style={{ height }} role="img" aria-label="Asistencia por día de la semana en las últimas 8 semanas">
          {data.map((r, ri) => (
            <div key={r.label} className="flex flex-1 flex-col items-center">
              <div className="flex items-end" style={{ gap, width: groupW, height: height - 4 }}>
                {SERIES.map((s, si) => {
                  const v = r[s.key];
                  const active = hover?.row === ri && hover.s === si;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      aria-label={`${DAY[r.label]}: ${v} ${s.label.toLowerCase()}`}
                      onPointerEnter={() => setHover({ row: ri, s: si })}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover({ row: ri, s: si })}
                      onBlur={() => setHover(null)}
                      className="relative h-full outline-none"
                      style={{ width: bar }}
                    >
                      <span
                        className="absolute inset-x-0 bottom-0 rounded-t-[4px] transition-opacity"
                        style={{
                          height: `${Math.max(v ? 3 : 0, (v / max) * 100)}%`,
                          background: s.color,
                          opacity: hover && !active ? 0.45 : 1,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between gap-2 px-1 text-xs text-muted-foreground">
          {data.map((r) => (
            <span key={r.label} className="flex-1 text-center">{r.label}</span>
          ))}
        </div>
        {hv && (
          <div role="status" className="pointer-events-none absolute top-0 right-0 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
            <p className="text-muted-foreground">{DAY[hv.row.label]}</p>
            <p className="flex items-center gap-2">
              <span className="size-2 rounded-sm" style={{ background: hv.s.color }} aria-hidden />
              {hv.s.label}
              <span className="pl-2 font-semibold">{hv.row[hv.s.key]}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
