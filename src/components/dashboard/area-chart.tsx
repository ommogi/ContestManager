"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fmt, localToUtc } from "@/lib/time";

type Point = { date: string; value: number };

/** Escala "bonita" del eje Y: 4 tramos con valores redondos. */
function niceMax(max: number) {
  if (max <= 0) return 4;
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return step * 4;
}

/**
 * Gráfico de área de una sola serie, con cruz y tooltip al pasar el ratón o con el teclado (← →).
 * `format` da formato a los valores; `compact` a las marcas del eje.
 */
export function AreaChart({
  data,
  label,
  format,
  compact,
  height = 260,
}: {
  data: Point[];
  label: string;
  format: (v: number) => string;
  compact: (v: number) => string;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const gradientId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 16, right: 12, bottom: 36, left: 48 };
  const w = width - pad.left - pad.right;
  const h = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const x = (i: number) => pad.left + (data.length <= 1 ? w / 2 : (i / (data.length - 1)) * w);
  const y = (v: number) => pad.top + h - (v / max) * h;

  const { line, area } = useMemo(() => {
    const pts = data.map((d, i) => [x(i), y(d.value)] as const);
    const l = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
    return { line: l, area: `${l} L${x(data.length - 1)},${pad.top + h} L${x(0)},${pad.top + h} Z` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, width, max]);

  const ticks = [0, 1, 2, 3, 4].map((t) => (max / 4) * t);
  const labelEvery = Math.max(1, Math.round(data.length / (width < 500 ? 4 : 7)));
  const dayLabel = (d: string, pattern: string) => fmt(localToUtc(d, "12:00"), pattern);

  const pick = (clientX: number) => {
    const rect = ref.current!.getBoundingClientRect();
    const rel = clientX - rect.left - pad.left;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round((rel / w) * (data.length - 1)))));
  };

  const hv = hover != null ? data[hover] : null;
  const tipLeft = hover != null ? Math.min(Math.max(x(hover) + 12, pad.left), width - 190) : 0;

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}: gráfico de los últimos ${data.length} días`}
        tabIndex={0}
        className="outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-lg"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((v) => Math.min(data.length - 1, (v ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? data.length) - 1));
          if (e.key === "Escape") setHover(null);
        }}
        onBlur={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={pad.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
              {compact(t)}
            </text>
          </g>
        ))}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke="var(--chart-1)" strokeOpacity={0.85} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {data.map((d, i) =>
          i % labelEvery === 0 && i !== hover ? (
            <text key={d.date} x={x(i)} y={height - 12} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {dayLabel(d.date, "d MMM")}
            </text>
          ) : null,
        )}
        {hv && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + h} stroke="var(--foreground)" strokeOpacity={0.5} strokeWidth={1} />
            <circle cx={x(hover)} cy={y(hv.value)} r={5} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} />
            <g transform={`translate(${x(hover)}, ${height - 17})`}>
              <rect x={-30} y={-13} width={60} height={24} rx={12} fill="var(--foreground)" />
              <text textAnchor="middle" dy="0.32em" className="fill-background text-[11px] font-medium">
                {dayLabel(hv.date, "d MMM")}
              </text>
            </g>
          </g>
        )}
      </svg>
      {hv && hover != null && (
        <div
          className="pointer-events-none absolute rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"
          style={{ left: tipLeft, top: Math.max(0, y(hv.value) - 56) }}
          role="status"
        >
          <p className="mb-1 text-muted-foreground first-letter:uppercase">{dayLabel(hv.date, "EEE d 'de' MMM")}</p>
          <p className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-[var(--chart-1)]" aria-hidden />
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto pl-3 font-semibold text-foreground">{format(hv.value)}</span>
          </p>
        </div>
      )}
    </div>
  );
}
