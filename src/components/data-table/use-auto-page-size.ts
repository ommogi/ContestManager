"use client";

import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { rescalePageIndex, rowsPerPage } from "./page-size";

type Pagination = { pageIndex: number; pageSize: number };

const DESKTOP = "(min-width: 64rem)"; // `lg`, cuando el contenido tiene alto fijo y scroll propio

/**
 * ¿Está la tabla dentro de una columna de alto acotado (ver `fillChain`)? Si su panel no es hijo de una
 * columna flexible, el área de filas crece con el contenido y medirla no diría cuánto cabe.
 */
function isBounded(el: HTMLElement): boolean {
  const parent = el.closest("[data-fill]")?.parentElement;
  if (!parent) return false;
  const style = getComputedStyle(parent);
  return style.display === "flex" && style.flexDirection === "column";
}

/** Alto de fila: la más alta de las que hay pintadas, para que ninguna página desborde. */
function rowHeight(el: HTMLElement): number {
  let h = 0;
  el.querySelectorAll("tbody > tr").forEach((tr) => {
    h = Math.max(h, tr.getBoundingClientRect().height);
  });
  return h;
}

/**
 * Tamaño de página automático: en escritorio mide el área de filas (ResizeObserver) y pone tantas filas
 * como quepan (mín. 5, máx. `max`), manteniendo a la vista la primera fila al redimensionar. En móvil y
 * tableta usa `fallback`. Devuelve el ref para el contenedor que se mide (con la tabla dentro, `thead`
 * incluido). `enabled = false` deja el tamaño fijo.
 */
export function useAutoPageSize(
  setPagination: Dispatch<SetStateAction<Pagination>>,
  { fallback, max, enabled = true }: { fallback: number; max?: number; enabled?: boolean },
) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  // La primera medida conserva la página de la URL; las siguientes reajustan la página para no saltar.
  const measured = useRef(false);

  useLayoutEffect(() => {
    if (!enabled || !el) return;
    const mq = window.matchMedia(DESKTOP);
    const measure = () => {
      let next = fallback;
      if (mq.matches && isBounded(el)) {
        const head = el.querySelector("thead")?.getBoundingClientRect().height ?? 0;
        next = rowsPerPage(el.clientHeight - head, rowHeight(el), { max });
      }
      const first = !measured.current;
      measured.current = true;
      setPagination((p) =>
        p.pageSize === next ? p : { pageSize: next, pageIndex: first ? p.pageIndex : rescalePageIndex(p.pageIndex, p.pageSize, next) },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    mq.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      mq.removeEventListener("change", measure);
    };
  }, [el, enabled, fallback, max, setPagination]);

  return setEl;
}
