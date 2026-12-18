"use client";

import { AreaChart } from "./area-chart";
import { money } from "@/lib/format";

type Point = { date: string; value: number };

const compactEuros = (cents: number) => {
  const e = cents / 100;
  return e >= 1000 ? `${(e / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} k€` : `${Math.round(e)} €`;
};

// Envoltorios cliente: las funciones de formato no pueden pasar del servidor al cliente.
export function RevenueChart({ data }: { data: Point[] }) {
  return <AreaChart data={data} label="Ingresos" format={money} compact={compactEuros} />;
}

export function SessionsChart({ data }: { data: Point[] }) {
  return <AreaChart data={data} label="Sesiones" format={(v) => `${v} sesiones`} compact={(v) => String(Math.round(v))} />;
}
